package screens

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"

	"github.com/santifer/career-ops/dashboard/internal/data"
	"github.com/santifer/career-ops/dashboard/internal/model"
	"github.com/santifer/career-ops/dashboard/internal/theme"
)

// -- Scan view modes --

const (
	scanModeRun    = 0
	scanModeConfig = 1
)

// -- Config sub-tabs --

const (
	configTabCompanies = 0
	configTabQueries   = 1
	configTabTitle     = 2
	configTabLocation  = 3
)

// -- Messages --

// ScanLineMsg carries one line of scan subprocess output.
type ScanLineMsg struct{ Line string }

// ScanDoneMsg signals the scan subprocess has exited.
type ScanDoneMsg struct{ Err error }

// ScanOpenPipelineMsg tells the main app to switch to the Pipeline screen.
type ScanOpenPipelineMsg struct{}

// ScanEditorClosedMsg is sent after the editor process exits.
type ScanEditorClosedMsg struct{ Err error }

// -- Model --

// ScanModel implements the scan trigger + portals.yml config screen.
type ScanModel struct {
	mode      int // scanModeRun | scanModeConfig
	configTab int // configTabCompanies | configTabQueries | configTabTitle | configTabLocation

	// RUN state
	scanning  bool
	outCh     <-chan string
	logLines  []string
	logScroll int
	logDone   bool

	// CONFIG state
	portals    *model.PortalsConfig
	portalsErr error

	// Companies list cursor/scroll
	compCursor int
	compScroll int

	// Queries list cursor/scroll
	queryCursor int
	queryScroll int

	width, height int
	theme         theme.Theme
	careerOpsPath string
}

// NewScanModel creates a scan screen, eagerly loading portals.yml.
func NewScanModel(t theme.Theme, careerOpsPath string, width, height int) ScanModel {
	m := ScanModel{
		mode:          scanModeRun,
		configTab:     configTabCompanies,
		theme:         t,
		careerOpsPath: careerOpsPath,
		width:         width,
		height:        height,
	}
	m.portals, m.portalsErr = data.ParsePortals(careerOpsPath)
	return m
}

// Resize updates the dimensions of the scan screen.
func (m *ScanModel) Resize(width, height int) {
	m.width = width
	m.height = height
}

// ReloadPortals re-reads portals.yml from disk.
func (m *ScanModel) ReloadPortals() {
	m.portals, m.portalsErr = data.ParsePortals(m.careerOpsPath)
}

// Init implements tea.Model.
func (m ScanModel) Init() tea.Cmd { return nil }

// Update handles all input for the scan screen.
func (m ScanModel) Update(msg tea.Msg) (ScanModel, tea.Cmd) {
	switch msg := msg.(type) {
	case ScanLineMsg:
		m.logLines = append(m.logLines, msg.Line)
		if m.scanning {
			// auto-scroll to tail while scan is live
			logH := m.logBodyHeight()
			if len(m.logLines) > logH {
				m.logScroll = len(m.logLines) - logH
			}
		}
		return m, waitForScanLine(m.outCh)

	case ScanDoneMsg:
		m.scanning = false
		m.logDone = true
		m.outCh = nil
		return m, func() tea.Msg { return PipelineRefreshMsg{} }

	case ScanEditorClosedMsg:
		m.portals, m.portalsErr = data.ParsePortals(m.careerOpsPath)
		return m, nil

	case tea.KeyMsg:
		if m.mode == scanModeRun {
			return m.handleRunKey(msg)
		}
		return m.handleConfigKey(msg)
	}
	return m, nil
}

// -- Key handlers --

func (m ScanModel) handleRunKey(msg tea.KeyMsg) (ScanModel, tea.Cmd) {
	switch msg.String() {
	case "right", "l":
		m.mode = scanModeConfig
	case "z":
		if !m.scanning {
			return m.launchProcess("node", "scan.mjs")
		}
	case "a":
		if !m.scanning {
			return m.launchProcess("claude", "-p", "/career-ops scan")
		}
	case "d":
		if !m.scanning {
			return m.launchProcess("node", "scan.mjs", "--dry-run")
		}
	case "p":
		return m, func() tea.Msg { return ScanOpenPipelineMsg{} }
	case "up", "k":
		if m.logScroll > 0 {
			m.logScroll--
		}
	case "down", "j":
		maxS := len(m.logLines) - m.logBodyHeight()
		if maxS > 0 && m.logScroll < maxS {
			m.logScroll++
		}
	}
	return m, nil
}

func (m ScanModel) handleConfigKey(msg tea.KeyMsg) (ScanModel, tea.Cmd) {
	switch msg.String() {
	case "left", "h":
		m.mode = scanModeRun
	case "right", "l", "f":
		m.configTab = (m.configTab + 1) % 4
	case "r":
		m.portals, m.portalsErr = data.ParsePortals(m.careerOpsPath)
	case "e":
		return m, scanOpenEditorCmd(filepath.Join(m.careerOpsPath, "portals.yml"))
	case "p":
		return m, func() tea.Msg { return ScanOpenPipelineMsg{} }
	default:
		switch m.configTab {
		case configTabCompanies:
			return m.handleCompaniesKey(msg)
		case configTabQueries:
			return m.handleQueriesKey(msg)
		}
	}
	return m, nil
}

func (m ScanModel) handleCompaniesKey(msg tea.KeyMsg) (ScanModel, tea.Cmd) {
	if m.portals == nil {
		return m, nil
	}
	n := len(m.portals.TrackedCompanies)
	switch msg.String() {
	case "down", "j":
		if m.compCursor < n-1 {
			m.compCursor++
			m.adjustCompScroll()
		}
	case "up", "k":
		if m.compCursor > 0 {
			m.compCursor--
			m.adjustCompScroll()
		}
	case "g":
		m.compCursor = 0
		m.compScroll = 0
	case "G":
		if n > 0 {
			m.compCursor = n - 1
			m.adjustCompScroll()
		}
	case " ":
		if n > 0 && m.compCursor < n {
			name := m.portals.TrackedCompanies[m.compCursor].Name
			if err := data.ToggleEnabled(m.careerOpsPath, name); err == nil {
				m.portals.TrackedCompanies[m.compCursor].Enabled =
					!m.portals.TrackedCompanies[m.compCursor].Enabled
			}
		}
	}
	return m, nil
}

func (m ScanModel) handleQueriesKey(msg tea.KeyMsg) (ScanModel, tea.Cmd) {
	if m.portals == nil {
		return m, nil
	}
	n := len(m.portals.SearchQueries)
	switch msg.String() {
	case "down", "j":
		if m.queryCursor < n-1 {
			m.queryCursor++
			m.adjustQueryScroll()
		}
	case "up", "k":
		if m.queryCursor > 0 {
			m.queryCursor--
			m.adjustQueryScroll()
		}
	case "g":
		m.queryCursor = 0
		m.queryScroll = 0
	case "G":
		if n > 0 {
			m.queryCursor = n - 1
			m.adjustQueryScroll()
		}
	case " ":
		if n > 0 && m.queryCursor < n {
			name := m.portals.SearchQueries[m.queryCursor].Name
			if err := data.ToggleEnabled(m.careerOpsPath, name); err == nil {
				m.portals.SearchQueries[m.queryCursor].Enabled =
					!m.portals.SearchQueries[m.queryCursor].Enabled
			}
		}
	}
	return m, nil
}

func (m *ScanModel) adjustCompScroll() {
	listH := m.listBodyHeight()
	margin := 2
	if m.compCursor >= m.compScroll+listH-margin {
		m.compScroll = m.compCursor - listH + margin + 1
	}
	if m.compCursor < m.compScroll+margin {
		m.compScroll = m.compCursor - margin
	}
	if m.compScroll < 0 {
		m.compScroll = 0
	}
}

func (m *ScanModel) adjustQueryScroll() {
	listH := m.listBodyHeight()
	margin := 2
	if m.queryCursor >= m.queryScroll+listH-margin {
		m.queryScroll = m.queryCursor - listH + margin + 1
	}
	if m.queryCursor < m.queryScroll+margin {
		m.queryScroll = m.queryCursor - margin
	}
	if m.queryScroll < 0 {
		m.queryScroll = 0
	}
}

// -- Height helpers --

// chromeRows is the number of fixed rows: header + mode-tabs + divider + help.
func (m ScanModel) chromeRows() int { return 4 }

// logBodyHeight is the available rows for the RUN log area.
func (m ScanModel) logBodyHeight() int {
	// chrome + 3 action rows + 2 dividers
	used := m.chromeRows() + 5
	h := m.height - used
	if h < 3 {
		h = 3
	}
	return h
}

// listBodyHeight is the available rows for a CONFIG list (companies/queries).
func (m ScanModel) listBodyHeight() int {
	// chrome + config-sub-tabs row + divider
	used := m.chromeRows() + 2
	h := m.height - used
	if h < 3 {
		h = 3
	}
	return h
}

// -- Subprocess launch --

func (m ScanModel) launchProcess(name string, args ...string) (ScanModel, tea.Cmd) {
	cmd := exec.Command(name, args...)
	cmd.Dir = m.careerOpsPath

	pr, pw := io.Pipe()
	cmd.Stdout = pw
	cmd.Stderr = pw

	if err := cmd.Start(); err != nil {
		m.logLines = append(m.logLines, "Error starting process: "+err.Error())
		return m, nil
	}

	ch := make(chan string, 256)
	go func() {
		cmd.Wait() //nolint:errcheck
		pw.Close()
	}()
	go func() {
		sc := bufio.NewScanner(pr)
		for sc.Scan() {
			ch <- sc.Text()
		}
		close(ch)
	}()

	m.scanning = true
	m.logDone = false
	m.logLines = []string{}
	m.logScroll = 0
	m.outCh = ch
	return m, waitForScanLine(ch)
}

func waitForScanLine(ch <-chan string) tea.Cmd {
	return func() tea.Msg {
		line, ok := <-ch
		if !ok {
			return ScanDoneMsg{}
		}
		return ScanLineMsg{Line: line}
	}
}

func scanOpenEditorCmd(path string) tea.Cmd {
	editor := os.Getenv("EDITOR")
	if editor == "" {
		editor = os.Getenv("VISUAL")
	}
	if editor == "" {
		for _, e := range []string{"nano", "vim", "vi"} {
			if _, err := exec.LookPath(e); err == nil {
				editor = e
				break
			}
		}
	}
	if editor == "" {
		editor = "vi"
	}
	return tea.ExecProcess(exec.Command(editor, path), func(err error) tea.Msg {
		return ScanEditorClosedMsg{Err: err}
	})
}

// -- View --

func (m ScanModel) View() string {
	header := m.renderHeader()
	modeTabs := m.renderModeTabs()
	divider := lipgloss.NewStyle().Foreground(m.theme.Overlay).Render(strings.Repeat("─", m.width))
	var body string
	if m.mode == scanModeRun {
		body = m.renderRunBody()
	} else {
		body = m.renderConfigBody()
	}
	help := m.renderHelp()
	return lipgloss.JoinVertical(lipgloss.Left, header, modeTabs, divider, body, help)
}

func (m ScanModel) renderHeader() string {
	style := lipgloss.NewStyle().
		Bold(true).
		Background(m.theme.Surface).
		Width(m.width).
		Padding(0, 2)

	title := lipgloss.NewStyle().Bold(true).Foreground(m.theme.Green).Render("SCAN")

	var right string
	if m.portals != nil {
		total := len(m.portals.TrackedCompanies)
		enabled := 0
		for _, c := range m.portals.TrackedCompanies {
			if c.Enabled {
				enabled++
			}
		}
		right = lipgloss.NewStyle().Foreground(m.theme.Subtext).Render(
			fmt.Sprintf("%d companies · %d enabled", total, enabled))
	} else {
		right = lipgloss.NewStyle().Foreground(m.theme.Red).Render("portals.yml not found")
	}

	gap := m.width - lipgloss.Width(title) - lipgloss.Width(right) - 4
	if gap < 1 {
		gap = 1
	}
	return style.Render(title + strings.Repeat(" ", gap) + right)
}

func (m ScanModel) renderModeTabs() string {
	runLabel := " RUN "
	cfgLabel := " CONFIG "

	activeStyle := lipgloss.NewStyle().Bold(true).Foreground(m.theme.Blue)
	inactiveStyle := lipgloss.NewStyle().Foreground(m.theme.Subtext)
	sep := lipgloss.NewStyle().Foreground(m.theme.Overlay).Render("│")

	var run, cfg string
	if m.mode == scanModeRun {
		run = activeStyle.Render(runLabel)
		cfg = inactiveStyle.Render(cfgLabel)
	} else {
		run = inactiveStyle.Render(runLabel)
		cfg = activeStyle.Render(cfgLabel)
	}
	return lipgloss.NewStyle().Padding(0, 1).Render(run + sep + cfg)
}

func (m ScanModel) renderRunBody() string {
	pad := lipgloss.NewStyle().Padding(0, 2)
	dim := lipgloss.NewStyle().Foreground(m.theme.Subtext)
	hint := lipgloss.NewStyle().Foreground(m.theme.Overlay)
	bold := lipgloss.NewStyle().Bold(true).Foreground(m.theme.Text)
	keyStyle := lipgloss.NewStyle().Bold(true).Foreground(m.theme.Blue)
	divider := pad.Render(lipgloss.NewStyle().Foreground(m.theme.Overlay).Render(strings.Repeat("─", m.width-4)))

	var lines []string

	if m.scanning {
		lines = append(lines,
			pad.Render(dim.Render("Scan in progress — ↑↓ to scroll log")),
			"",
		)
	} else {
		lines = append(lines,
			pad.Render(keyStyle.Render("[z]")+"  "+bold.Render("Zero-token scan")+"   "+hint.Render("~30s · Greenhouse / Ashby / Lever APIs")),
			pad.Render(keyStyle.Render("[a]")+"  "+bold.Render("AI-powered scan")+"   "+hint.Render("uses Claude · any company format")),
			pad.Render(keyStyle.Render("[d]")+"  "+bold.Render("Dry run")+"           "+hint.Render("preview only, no pipeline writes")),
			"",
		)
		if m.portalsErr != nil {
			lines = append(lines,
				pad.Render(lipgloss.NewStyle().Foreground(m.theme.Red).Render(
					"portals.yml not found — switch to CONFIG to set up or copy templates/portals.example.yml")),
				"",
			)
		}
	}

	lines = append(lines, divider)

	// Log area
	logH := m.logBodyHeight()
	if len(m.logLines) == 0 {
		if m.logDone {
			lines = append(lines,
				pad.Render(lipgloss.NewStyle().Foreground(m.theme.Green).Bold(true).Render("✓ Scan complete.")),
				pad.Render(hint.Render("[p] jump to Pipeline to process new offers")),
			)
		} else {
			lines = append(lines, pad.Render(hint.Render("Press [z] to run zero-token scan, [a] for AI-powered scan.")))
		}
	} else {
		visible := m.logLines
		if m.logScroll > 0 && m.logScroll < len(visible) {
			visible = visible[m.logScroll:]
		}
		if len(visible) > logH {
			visible = visible[:logH]
		}
		for _, l := range visible {
			lines = append(lines, pad.Render(dim.Render(l)))
		}
		if m.logDone {
			lines = append(lines, divider)
			lines = append(lines,
				pad.Render(lipgloss.NewStyle().Foreground(m.theme.Green).Bold(true).Render("✓ Scan complete. ")+
					hint.Render("[p] jump to Pipeline to process new offers")),
			)
		}
	}

	return strings.Join(lines, "\n")
}

func (m ScanModel) renderConfigBody() string {
	var sections []string

	// Config sub-tabs row
	tabNames := []string{"COMPANIES", "QUERIES", "TITLE FILTER", "LOCATION"}
	var tabParts []string
	for i, name := range tabNames {
		var label string
		switch i {
		case configTabCompanies:
			if m.portals != nil {
				label = fmt.Sprintf(" %s (%d) ", name, len(m.portals.TrackedCompanies))
			} else {
				label = " " + name + " "
			}
		case configTabQueries:
			if m.portals != nil {
				label = fmt.Sprintf(" %s (%d) ", name, len(m.portals.SearchQueries))
			} else {
				label = " " + name + " "
			}
		default:
			label = " " + name + " "
		}
		if i == m.configTab {
			tabParts = append(tabParts, lipgloss.NewStyle().Bold(true).Foreground(m.theme.Blue).Render(label))
		} else {
			tabParts = append(tabParts, lipgloss.NewStyle().Foreground(m.theme.Subtext).Render(label))
		}
	}
	sections = append(sections, lipgloss.NewStyle().Padding(0, 1).Render(strings.Join(tabParts, "  ")))

	divider := lipgloss.NewStyle().Foreground(m.theme.Overlay).Render(strings.Repeat("─", m.width))
	sections = append(sections, divider)

	if m.portals == nil {
		pad := lipgloss.NewStyle().Padding(1, 2)
		errMsg := "portals.yml not found"
		if m.portalsErr != nil {
			errMsg = m.portalsErr.Error()
		}
		sections = append(sections,
			pad.Render(lipgloss.NewStyle().Foreground(m.theme.Red).Render(errMsg)),
			pad.Render(lipgloss.NewStyle().Foreground(m.theme.Subtext).Render(
				"Copy templates/portals.example.yml → portals.yml to get started, then press [r] to reload.")),
		)
		return strings.Join(sections, "\n")
	}

	switch m.configTab {
	case configTabCompanies:
		sections = append(sections, m.renderCompanies())
	case configTabQueries:
		sections = append(sections, m.renderQueries())
	case configTabTitle:
		sections = append(sections, m.renderTitleFilter())
	case configTabLocation:
		sections = append(sections, m.renderLocation())
	}

	return strings.Join(sections, "\n")
}

func (m ScanModel) renderCompanies() string {
	companies := m.portals.TrackedCompanies
	listH := m.listBodyHeight()
	pad := lipgloss.NewStyle().Padding(0, 2)
	dim := lipgloss.NewStyle().Foreground(m.theme.Subtext)

	nameW := 22
	tagW := 5
	urlW := m.width - nameW - tagW - 12
	if urlW < 20 {
		urlW = 20
	}

	start := m.compScroll
	end := start + listH - 1 // -1 for scroll indicator
	if end > len(companies) {
		end = len(companies)
	}

	var lines []string
	for i := start; i < end; i++ {
		c := companies[i]
		selected := i == m.compCursor

		check := lipgloss.NewStyle().Foreground(m.theme.Red).Render("✗")
		if c.Enabled {
			check = lipgloss.NewStyle().Foreground(m.theme.Green).Bold(true).Render("✓")
		}

		nameStyle := lipgloss.NewStyle().Foreground(m.theme.Text).Width(nameW)
		urlStyle := lipgloss.NewStyle().Foreground(m.theme.Overlay).Width(urlW)

		tag := ""
		if c.API != "" {
			switch {
			case strings.Contains(c.API, "greenhouse"):
				tag = lipgloss.NewStyle().Foreground(m.theme.Sky).Render("[gh] ")
			case strings.Contains(c.API, "ashby"):
				tag = lipgloss.NewStyle().Foreground(m.theme.Sky).Render("[ash]")
			case strings.Contains(c.API, "lever"):
				tag = lipgloss.NewStyle().Foreground(m.theme.Sky).Render("[lv] ")
			default:
				tag = lipgloss.NewStyle().Foreground(m.theme.Sky).Render("[api]")
			}
		} else if c.ScanMethod == "websearch" {
			tag = lipgloss.NewStyle().Foreground(m.theme.Yellow).Render("[ws] ")
		}

		row := fmt.Sprintf("%s  %s  %s  %s",
			check,
			nameStyle.Render(truncateRunes(c.Name, nameW)),
			urlStyle.Render(truncateRunes(c.CareersURL, urlW)),
			tag,
		)

		if selected {
			sel := lipgloss.NewStyle().Background(m.theme.Overlay).Width(m.width - 4)
			lines = append(lines, pad.Render(sel.Render(" "+row)))
		} else {
			lines = append(lines, pad.Render(" "+row))
		}
	}

	if len(lines) == 0 {
		lines = append(lines, pad.Render(dim.Render("No companies configured.")))
	}

	// Scroll indicator
	indicator := fmt.Sprintf("%d–%d of %d", start+1, end, len(companies))
	lines = append(lines, pad.Render(dim.Render(indicator)))

	return strings.Join(lines, "\n")
}

func (m ScanModel) renderQueries() string {
	queries := m.portals.SearchQueries
	listH := m.listBodyHeight()
	pad := lipgloss.NewStyle().Padding(0, 2)
	dim := lipgloss.NewStyle().Foreground(m.theme.Subtext)

	nameW := 35
	queryW := m.width - nameW - 8
	if queryW < 20 {
		queryW = 20
	}

	start := m.queryScroll
	end := start + listH - 1
	if end > len(queries) {
		end = len(queries)
	}

	var lines []string
	for i := start; i < end; i++ {
		q := queries[i]
		selected := i == m.queryCursor

		check := lipgloss.NewStyle().Foreground(m.theme.Red).Render("✗")
		if q.Enabled {
			check = lipgloss.NewStyle().Foreground(m.theme.Green).Bold(true).Render("✓")
		}

		nameStyle := lipgloss.NewStyle().Foreground(m.theme.Text).Width(nameW)
		qStyle := lipgloss.NewStyle().Foreground(m.theme.Overlay).Width(queryW)

		row := fmt.Sprintf("%s  %s  %s",
			check,
			nameStyle.Render(truncateRunes(q.Name, nameW)),
			qStyle.Render(truncateRunes(q.Query, queryW)),
		)

		if selected {
			sel := lipgloss.NewStyle().Background(m.theme.Overlay).Width(m.width - 4)
			lines = append(lines, pad.Render(sel.Render(" "+row)))
		} else {
			lines = append(lines, pad.Render(" "+row))
		}
	}

	if len(lines) == 0 {
		lines = append(lines, pad.Render(dim.Render("No search queries configured.")))
	}

	indicator := fmt.Sprintf("%d–%d of %d", start+1, end, len(queries))
	lines = append(lines, pad.Render(dim.Render(indicator)))

	return strings.Join(lines, "\n")
}

func (m ScanModel) renderTitleFilter() string {
	pad := lipgloss.NewStyle().Padding(0, 2)
	labelStyle := lipgloss.NewStyle().Foreground(m.theme.Sky).Bold(true)
	valueStyle := lipgloss.NewStyle().Foreground(m.theme.Text)
	dim := lipgloss.NewStyle().Foreground(m.theme.Subtext)

	tf := m.portals.TitleFilter
	kw := m.width - 6

	return strings.Join([]string{
		pad.Render(labelStyle.Render("Positive") + "  " + dim.Render(fmt.Sprintf("%d keywords — at least one must match", len(tf.Positive)))),
		pad.Render(valueStyle.Render(joinKeywords(tf.Positive, kw))),
		"",
		pad.Render(labelStyle.Render("Negative") + "  " + dim.Render(fmt.Sprintf("%d keywords — any match = reject", len(tf.Negative)))),
		pad.Render(valueStyle.Render(joinKeywords(tf.Negative, kw))),
		"",
		pad.Render(labelStyle.Render("Seniority boost") + "  " + dim.Render(fmt.Sprintf("%d keywords — elevate, don't filter", len(tf.SeniorityBoost)))),
		pad.Render(valueStyle.Render(joinKeywords(tf.SeniorityBoost, kw))),
		"",
		pad.Render(dim.Render("[e] open portals.yml in $EDITOR to modify keywords")),
	}, "\n")
}

func (m ScanModel) renderLocation() string {
	pad := lipgloss.NewStyle().Padding(0, 2)
	labelStyle := lipgloss.NewStyle().Foreground(m.theme.Sky).Bold(true)
	valueStyle := lipgloss.NewStyle().Foreground(m.theme.Text)
	dim := lipgloss.NewStyle().Foreground(m.theme.Subtext)
	kw := m.width - 6

	if m.portals.LocationFilter == nil {
		return strings.Join([]string{
			pad.Render(lipgloss.NewStyle().Foreground(m.theme.Yellow).Render("Location filter: DISABLED")),
			pad.Render(dim.Render("All locations pass. Add a location_filter: block to portals.yml to restrict.")),
			"",
			pad.Render(dim.Render("[e] open portals.yml in $EDITOR to configure")),
		}, "\n")
	}

	lf := m.portals.LocationFilter
	return strings.Join([]string{
		pad.Render(lipgloss.NewStyle().Foreground(m.theme.Green).Render("Location filter: ACTIVE")),
		"",
		pad.Render(labelStyle.Render("Always allow") + "  " + dim.Render("(rescues multi-location postings — checked before block)")),
		pad.Render(valueStyle.Render(joinKeywords(lf.AlwaysAllow, kw))),
		"",
		pad.Render(labelStyle.Render("Allow") + "  " + dim.Render("(at least one must match)")),
		pad.Render(valueStyle.Render(joinKeywords(lf.Allow, kw))),
		"",
		pad.Render(labelStyle.Render("Block") + "  " + dim.Render("(reject if any keyword present)")),
		pad.Render(valueStyle.Render(joinKeywords(lf.Block, kw))),
		"",
		pad.Render(dim.Render("[e] open portals.yml in $EDITOR to modify")),
	}, "\n")
}

func (m ScanModel) renderHelp() string {
	style := lipgloss.NewStyle().
		Foreground(m.theme.Subtext).
		Background(m.theme.Surface).
		Width(m.width).
		Padding(0, 1)
	keyS := lipgloss.NewStyle().Bold(true).Foreground(m.theme.Text)
	descS := lipgloss.NewStyle().Foreground(m.theme.Subtext)
	brand := lipgloss.NewStyle().Foreground(m.theme.Overlay).Render("career-ops")

	var keys string
	if m.mode == scanModeRun {
		if m.scanning {
			keys = keyS.Render("↑↓") + descS.Render(" scroll log  ") +
				keyS.Render("→") + descS.Render(" config  ") +
				keyS.Render("1-5") + descS.Render(" section  ") +
				keyS.Render("q") + descS.Render(" quit")
		} else {
			keys = keyS.Render("z") + descS.Render(" zero-token  ") +
				keyS.Render("a") + descS.Render(" AI scan  ") +
				keyS.Render("d") + descS.Render(" dry run  ") +
				keyS.Render("p") + descS.Render(" pipeline  ") +
				keyS.Render("→") + descS.Render(" config  ") +
				keyS.Render("1-5") + descS.Render(" section  ") +
				keyS.Render("q") + descS.Render(" quit")
		}
	} else {
		listNav := ""
		if m.configTab == configTabCompanies || m.configTab == configTabQueries {
			listNav = keyS.Render("↑↓/jk") + descS.Render(" nav  ") +
				keyS.Render("Space") + descS.Render(" toggle  ")
		}
		keys = listNav +
			keyS.Render("→/f") + descS.Render(" next tab  ") +
			keyS.Render("e") + descS.Render(" editor  ") +
			keyS.Render("r") + descS.Render(" reload  ") +
			keyS.Render("p") + descS.Render(" pipeline  ") +
			keyS.Render("←") + descS.Render(" run  ") +
			keyS.Render("1-5") + descS.Render(" section  ") +
			keyS.Render("q") + descS.Render(" quit")
	}

	gap := m.width - lipgloss.Width(keys) - lipgloss.Width(brand) - 2
	if gap < 1 {
		gap = 1
	}
	return style.Render(keys + strings.Repeat(" ", gap) + brand)
}

// -- Helpers --

func joinKeywords(kws []string, maxWidth int) string {
	if len(kws) == 0 {
		return "(none)"
	}
	joined := strings.Join(kws, ", ")
	if len(joined) <= maxWidth {
		return joined
	}
	return joined[:maxWidth-3] + "..."
}
