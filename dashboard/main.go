package main

import (
	"flag"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"

	"github.com/santifer/career-ops/dashboard/internal/data"
	"github.com/santifer/career-ops/dashboard/internal/model"
	"github.com/santifer/career-ops/dashboard/internal/theme"
	"github.com/santifer/career-ops/dashboard/internal/ui/screens"
)

// navBarRows is the number of rows consumed by the persistent top nav.
const navBarRows = 2

type viewState int

const (
	viewPipeline viewState = iota
	viewScan
	viewReport
	viewProgress
	viewResumes
	viewProfile
	viewCV
)

type appModel struct {
	pipeline        screens.PipelineModel
	scan            screens.ScanModel
	viewer          screens.ViewerModel
	progress        screens.ProgressModel
	resumes         screens.ResumesModel
	profileViewer   screens.ViewerModel
	cvViewer        screens.ViewerModel
	state           viewState
	careerOpsPath   string
	theme           theme.Theme
	progressMetrics model.ProgressMetrics
	width           int
	height          int
}

func (m *appModel) reloadPipelineData() {
	apps := data.ParseApplications(m.careerOpsPath)
	metrics := data.ComputeMetrics(apps)
	m.progressMetrics = data.ComputeProgressMetrics(apps)
	m.pipeline = m.pipeline.WithReloadedData(apps, metrics)
}

func (m appModel) Init() tea.Cmd {
	return nil
}

func (m appModel) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.width = msg.Width
		m.height = msg.Height
		pm, cmd := m.pipeline.Update(msg)
		m.pipeline = pm
		contentH := msg.Height - navBarRows
		m.pipeline.Resize(msg.Width, contentH)
		m.scan.Resize(msg.Width, contentH)
		m.resumes.Resize(msg.Width, contentH)
		m.profileViewer.Resize(msg.Width, contentH)
		m.cvViewer.Resize(msg.Width, contentH)
		if m.state == viewReport {
			m.viewer.Resize(msg.Width, msg.Height)
		}
		if m.state == viewProgress {
			m.progress.Resize(msg.Width, msg.Height)
		}
		return m, cmd

	case screens.PipelineClosedMsg:
		return m, tea.Quit

	case screens.PipelineLoadReportMsg:
		archetype, tldr, remote, comp := data.LoadReportSummary(msg.CareerOpsPath, msg.ReportPath)
		m.pipeline.EnrichReport(msg.ReportPath, archetype, tldr, remote, comp)
		return m, nil

	case screens.PipelineUpdateStatusMsg:
		err := data.UpdateApplicationStatus(msg.CareerOpsPath, msg.App, msg.NewStatus)
		if err != nil {
			fmt.Fprintf(os.Stderr, "WARN: status update failed: %v\n", err)
		}
		m.reloadPipelineData()
		return m, nil

	case screens.PipelineRefreshMsg:
		m.reloadPipelineData()
		return m, nil

	case screens.PipelineOpenReportMsg:
		m.viewer = screens.NewViewerModel(
			m.theme,
			msg.Path, msg.Title,
			m.pipeline.Width(), m.height,
		)
		m.state = viewReport
		return m, nil

	case screens.ViewerClosedMsg:
		m.state = viewPipeline
		return m, nil

	case screens.PipelineOpenProgressMsg:
		m.progress = screens.NewProgressModel(
			theme.NewTheme("catppuccin-mocha"),
			m.progressMetrics,
			m.pipeline.Width(), m.height,
		)
		m.state = viewProgress
		return m, nil

	case screens.ProgressClosedMsg:
		m.state = viewPipeline
		return m, nil

	case screens.ScanOpenPipelineMsg:
		m.state = viewPipeline
		return m, nil

	case screens.ResumeOpenMsg:
		path := msg.Path
		return m, func() tea.Msg {
			return screens.PipelineOpenURLMsg{URL: path}
		}

	case screens.PipelineOpenURLMsg:
		url := msg.URL
		return m, func() tea.Msg {
			var cmd *exec.Cmd
			switch runtime.GOOS {
			case "darwin":
				cmd = exec.Command("open", url)
			case "linux":
				cmd = exec.Command("xdg-open", url)
			case "windows":
				cmd = exec.Command("cmd", "/c", "start", "", url)
			default:
				cmd = exec.Command("xdg-open", url)
			}
			_ = cmd.Run()
			return nil
		}
	}

	// Global nav shortcuts: 1-5 and Tab switch top-level sections.
	// Blocked while pipeline is in a text-input mode (search/status picker).
	isTopLevel := m.state == viewPipeline || m.state == viewScan ||
		m.state == viewResumes || m.state == viewProfile || m.state == viewCV
	if isTopLevel {
		if keyMsg, ok := msg.(tea.KeyMsg); ok {
			if !(m.state == viewPipeline && m.pipeline.IsInInputMode()) {
				switch keyMsg.String() {
				case "1":
					m.state = viewPipeline
					return m, nil
				case "2":
					m.state = viewScan
					return m, nil
				case "3":
					m.state = viewResumes
					return m, nil
				case "4":
					m.state = viewProfile
					return m, nil
				case "5":
					m.state = viewCV
					return m, nil
				case "tab":
					m.state = nextSection(m.state)
					return m, nil
				}
			}
		}
	}

	// q from scan or resumes quits.
	if m.state == viewScan || m.state == viewResumes {
		if keyMsg, ok := msg.(tea.KeyMsg); ok {
			if keyMsg.String() == "q" {
				return m, tea.Quit
			}
		}
	}

	// Dispatch to the active screen.
	if m.state == viewScan {
		sm, cmd := m.scan.Update(msg)
		m.scan = sm
		return m, cmd
	}

	if m.state == viewResumes {
		if keyMsg, ok := msg.(tea.KeyMsg); ok {
			if keyMsg.String() == "esc" {
				m.state = viewPipeline
				return m, nil
			}
		}
		rm, cmd := m.resumes.Update(msg)
		m.resumes = rm
		return m, cmd
	}

	if m.state == viewReport {
		vm, cmd := m.viewer.Update(msg)
		m.viewer = vm
		return m, cmd
	}
	if m.state == viewProgress {
		pg, cmd := m.progress.Update(msg)
		m.progress = pg
		return m, cmd
	}
	if m.state == viewProfile {
		pv, cmd := m.profileViewer.Update(msg)
		m.profileViewer = pv
		return m, cmd
	}
	if m.state == viewCV {
		cv, cmd := m.cvViewer.Update(msg)
		m.cvViewer = cv
		return m, cmd
	}
	pm, cmd := m.pipeline.Update(msg)
	m.pipeline = pm
	return m, cmd
}

func nextSection(s viewState) viewState {
	switch s {
	case viewPipeline:
		return viewScan
	case viewScan:
		return viewResumes
	case viewResumes:
		return viewProfile
	case viewProfile:
		return viewCV
	default:
		return viewPipeline
	}
}

func (m appModel) View() string {
	// Detail views replace the full screen (no nav bar).
	if m.state == viewReport {
		return m.viewer.View()
	}
	if m.state == viewProgress {
		return m.progress.View()
	}

	nav := m.renderNavBar()
	var content string
	switch m.state {
	case viewScan:
		content = m.scan.View()
	case viewResumes:
		content = m.resumes.View()
	case viewProfile:
		content = m.profileViewer.View()
	case viewCV:
		content = m.cvViewer.View()
	default:
		content = m.pipeline.View()
	}
	return lipgloss.JoinVertical(lipgloss.Left, nav, content)
}

// renderNavBar renders the persistent top navigation bar.
func (m appModel) renderNavBar() string {
	type navItem struct {
		key   string
		label string
		state viewState
	}
	items := []navItem{
		{"1", "Pipeline", viewPipeline},
		{"2", "Scan", viewScan},
		{"3", "Resumes", viewResumes},
		{"4", "Profile", viewProfile},
		{"5", "CV", viewCV},
	}

	brand := lipgloss.NewStyle().
		Bold(true).
		Foreground(m.theme.Text).
		Render("career-ops")
	dot := lipgloss.NewStyle().Foreground(m.theme.Overlay).Render("  ·  ")

	var parts []string
	for _, item := range items {
		keyStr := lipgloss.NewStyle().Foreground(m.theme.Overlay).Render("[" + item.key + "] ")
		if m.state == item.state {
			label := lipgloss.NewStyle().Bold(true).Foreground(m.theme.Blue).Render(item.label)
			parts = append(parts, keyStr+label)
		} else {
			label := lipgloss.NewStyle().Foreground(m.theme.Subtext).Render(item.label)
			parts = append(parts, keyStr+label)
		}
	}

	row := lipgloss.NewStyle().
		Background(m.theme.Base).
		Width(m.width).
		Padding(0, 2).
		Render(brand + dot + strings.Join(parts, "  "))

	divider := lipgloss.NewStyle().
		Foreground(m.theme.Overlay).
		Render(strings.Repeat("─", m.width))

	return lipgloss.JoinVertical(lipgloss.Left, row, divider)
}

func main() {
	pathFlag := flag.String("path", ".", "Path to career-ops directory")
	flag.Parse()

	careerOpsPath := *pathFlag

	apps := data.ParseApplications(careerOpsPath)
	if apps == nil {
		fmt.Fprintf(os.Stderr, "Error: could not find applications.md in %s or %s/data/\n", careerOpsPath, careerOpsPath)
		os.Exit(1)
	}

	metrics := data.ComputeMetrics(apps)
	progressMetrics := data.ComputeProgressMetrics(apps)

	t := theme.NewTheme("auto")
	initialW, initialH := 120, 40
	contentH := initialH - navBarRows

	pm := screens.NewPipelineModel(t, apps, metrics, careerOpsPath, initialW, contentH)
	for _, app := range apps {
		if app.ReportPath == "" {
			continue
		}
		archetype, tldr, remote, comp := data.LoadReportSummary(careerOpsPath, app.ReportPath)
		if archetype != "" || tldr != "" || remote != "" || comp != "" {
			pm.EnrichReport(app.ReportPath, archetype, tldr, remote, comp)
		}
	}

	profilePath := filepath.Join(careerOpsPath, "modes", "_profile.md")
	cvPath := filepath.Join(careerOpsPath, "cv.md")

	m := appModel{
		pipeline:        pm,
		scan:            screens.NewScanModel(t, careerOpsPath, initialW, contentH),
		resumes:         screens.NewResumesModel(t, careerOpsPath, initialW, contentH),
		profileViewer:   screens.NewViewerModel(t, profilePath, "Profile — modes/_profile.md", initialW, contentH),
		cvViewer:        screens.NewViewerModel(t, cvPath, "CV — cv.md", initialW, contentH),
		careerOpsPath:   careerOpsPath,
		theme:           t,
		progressMetrics: progressMetrics,
		width:           initialW,
		height:          initialH,
	}

	p := tea.NewProgram(m, tea.WithAltScreen())
	if _, err := p.Run(); err != nil {
		fmt.Fprintf(os.Stderr, "Error: %v\n", err)
		os.Exit(1)
	}
}
