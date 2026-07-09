package screens

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"

	"github.com/santifer/career-ops/dashboard/internal/theme"
)

// ResumeOpenMsg is emitted when a resume file should be opened in the system viewer.
type ResumeOpenMsg struct {
	Path string
}

type resumeFile struct {
	Name    string
	Path    string
	ModTime time.Time
	Size    int64
}

// ResumesModel lists generated CV/resume files from the output/ directory.
type ResumesModel struct {
	files    []resumeFile
	cursor   int
	width    int
	height   int
	theme    theme.Theme
	rootPath string
}

// NewResumesModel creates a new resumes screen.
func NewResumesModel(t theme.Theme, rootPath string, width, height int) ResumesModel {
	m := ResumesModel{
		theme:    t,
		rootPath: rootPath,
		width:    width,
		height:   height,
	}
	m.reload()
	return m
}

func (m *ResumesModel) Reload() {
	m.reload()
}

func (m *ResumesModel) reload() {
	outputPath := filepath.Join(m.rootPath, "output")
	entries, err := os.ReadDir(outputPath)
	if err != nil {
		m.files = nil
		return
	}
	var files []resumeFile
	for _, e := range entries {
		if e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		ext := strings.ToLower(filepath.Ext(e.Name()))
		if ext != ".pdf" && ext != ".html" && ext != ".tex" {
			continue
		}
		info, err := e.Info()
		if err != nil {
			continue
		}
		files = append(files, resumeFile{
			Name:    e.Name(),
			Path:    filepath.Join(outputPath, e.Name()),
			ModTime: info.ModTime(),
			Size:    info.Size(),
		})
	}
	sort.Slice(files, func(i, j int) bool {
		return files[i].ModTime.After(files[j].ModTime)
	})
	m.files = files
	if m.cursor >= len(m.files) && len(m.files) > 0 {
		m.cursor = len(m.files) - 1
	}
}

// Resize updates dimensions.
func (m *ResumesModel) Resize(width, height int) {
	m.width = width
	m.height = height
}

// Init implements tea.Model.
func (m ResumesModel) Init() tea.Cmd { return nil }

// Update handles input for the resumes screen.
func (m ResumesModel) Update(msg tea.Msg) (ResumesModel, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.KeyMsg:
		switch msg.String() {
		case "down", "j":
			if m.cursor < len(m.files)-1 {
				m.cursor++
			}
		case "up", "k":
			if m.cursor > 0 {
				m.cursor--
			}
		case "g":
			m.cursor = 0
		case "G":
			if len(m.files) > 0 {
				m.cursor = len(m.files) - 1
			}
		case "enter":
			if m.cursor < len(m.files) {
				path := m.files[m.cursor].Path
				return m, func() tea.Msg { return ResumeOpenMsg{Path: path} }
			}
		case "r":
			m.reload()
		}
	}
	return m, nil
}

// View renders the resumes screen.
func (m ResumesModel) View() string {
	header := m.renderHeader()
	body := m.renderBody()
	help := m.renderHelp()
	return lipgloss.JoinVertical(lipgloss.Left, header, body, help)
}

func (m ResumesModel) renderHeader() string {
	style := lipgloss.NewStyle().
		Bold(true).
		Foreground(m.theme.Text).
		Background(m.theme.Surface).
		Width(m.width).
		Padding(0, 2)

	title := lipgloss.NewStyle().Bold(true).Foreground(m.theme.Green).Render("RESUMES")
	info := lipgloss.NewStyle().Foreground(m.theme.Subtext).Render(fmt.Sprintf("%d files in output/", len(m.files)))

	gap := m.width - lipgloss.Width(title) - lipgloss.Width(info) - 4
	if gap < 1 {
		gap = 1
	}
	return style.Render(title + strings.Repeat(" ", gap) + info)
}

func (m ResumesModel) renderBody() string {
	padStyle := lipgloss.NewStyle().Padding(0, 2)

	if len(m.files) == 0 {
		dimStyle := lipgloss.NewStyle().Foreground(m.theme.Subtext)
		empty := lipgloss.NewStyle().Padding(2, 2).Render(
			dimStyle.Render("No resumes found in output/\n\n") +
				lipgloss.NewStyle().Foreground(m.theme.Overlay).Render("Run /career-ops pdf to generate one."),
		)
		return empty
	}

	extW := 5
	dateW := 10
	sizeW := 7

	var lines []string
	for i, f := range m.files {
		selected := i == m.cursor

		ext := strings.ToUpper(strings.TrimPrefix(filepath.Ext(f.Name), "."))
		baseName := strings.TrimSuffix(f.Name, filepath.Ext(f.Name))
		date := f.ModTime.Format("2006-01-02")
		size := formatResumeSize(f.Size)

		nameW := m.width - extW - dateW - sizeW - 18
		if nameW < 20 {
			nameW = 20
		}

		extStyle := lipgloss.NewStyle().Foreground(m.theme.Blue).Width(extW).Bold(true)
		nameStyle := lipgloss.NewStyle().Foreground(m.theme.Text).Width(nameW)
		dateStyle := lipgloss.NewStyle().Foreground(m.theme.Subtext).Width(dateW)
		sizeStyle := lipgloss.NewStyle().Foreground(m.theme.Overlay).Width(sizeW)

		line := extStyle.Render(ext) + "  " +
			nameStyle.Render(truncateRunes(baseName, nameW)) + "  " +
			dateStyle.Render(date) + "  " +
			sizeStyle.Render(size)

		if selected {
			selStyle := lipgloss.NewStyle().
				Background(m.theme.Overlay).
				Width(m.width - 4)
			lines = append(lines, padStyle.Render(selStyle.Render(" "+line)))
		} else {
			lines = append(lines, padStyle.Render(" "+line))
		}
	}

	availH := m.height - 4
	if availH < 1 {
		availH = 1
	}
	if len(lines) > availH {
		lines = lines[:availH]
	}

	return strings.Join(lines, "\n")
}

func (m ResumesModel) renderHelp() string {
	style := lipgloss.NewStyle().
		Foreground(m.theme.Subtext).
		Background(m.theme.Surface).
		Width(m.width).
		Padding(0, 1)

	keyStyle := lipgloss.NewStyle().Bold(true).Foreground(m.theme.Text)
	descStyle := lipgloss.NewStyle().Foreground(m.theme.Subtext)
	brand := lipgloss.NewStyle().Foreground(m.theme.Overlay).Render("career-ops")

	keys := keyStyle.Render("↑↓/jk") + descStyle.Render(" nav  ") +
		keyStyle.Render("Enter") + descStyle.Render(" open  ") +
		keyStyle.Render("r") + descStyle.Render(" refresh  ") +
		keyStyle.Render("1-4") + descStyle.Render(" switch section")

	gap := m.width - lipgloss.Width(keys) - lipgloss.Width(brand) - 2
	if gap < 1 {
		gap = 1
	}
	return style.Render(keys + strings.Repeat(" ", gap) + brand)
}

func formatResumeSize(bytes int64) string {
	if bytes < 1024 {
		return fmt.Sprintf("%dB", bytes)
	}
	if bytes < 1024*1024 {
		return fmt.Sprintf("%.0fK", float64(bytes)/1024)
	}
	return fmt.Sprintf("%.1fM", float64(bytes)/(1024*1024))
}
