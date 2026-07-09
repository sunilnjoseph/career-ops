package data

import (
	"os"
	"path/filepath"
	"strings"

	"github.com/santifer/career-ops/dashboard/internal/model"
	"gopkg.in/yaml.v3"
)

// ParsePortals reads and parses portals.yml from the career-ops root.
func ParsePortals(careerOpsPath string) (*model.PortalsConfig, error) {
	path := filepath.Join(careerOpsPath, "portals.yml")
	content, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var cfg model.PortalsConfig
	if err := yaml.Unmarshal(content, &cfg); err != nil {
		return nil, err
	}
	return &cfg, nil
}

// PortalsPath returns the absolute path to portals.yml.
func PortalsPath(careerOpsPath string) string {
	return filepath.Join(careerOpsPath, "portals.yml")
}

// ToggleEnabled flips the `enabled:` field for the named list item in portals.yml
// using targeted text replacement so comments and formatting are preserved.
func ToggleEnabled(careerOpsPath, blockName string) error {
	path := PortalsPath(careerOpsPath)
	raw, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	lines := strings.Split(string(raw), "\n")

	// Each list item starts with "  - name: <blockName>".
	nameMarker := "  - name: " + blockName
	inBlock := false

	for i, line := range lines {
		stripped := strings.TrimRight(line, " \t")

		// Block start: the exact name marker line.
		if stripped == nameMarker {
			inBlock = true
			continue
		}

		if !inBlock {
			continue
		}

		// A new list item at the same indentation level ends the block.
		if strings.HasPrefix(line, "  - ") {
			break
		}

		// A non-indented, non-comment, non-blank line signals a new YAML section.
		if len(line) > 0 && line[0] != ' ' && line[0] != '#' {
			break
		}

		trimmed := strings.TrimSpace(line)
		if trimmed == "enabled: true" || trimmed == "enabled: false" {
			indent := len(line) - len(strings.TrimLeft(line, " "))
			prefix := strings.Repeat(" ", indent)
			if trimmed == "enabled: true" {
				lines[i] = prefix + "enabled: false"
			} else {
				lines[i] = prefix + "enabled: true"
			}
			return os.WriteFile(path, []byte(strings.Join(lines, "\n")), 0644)
		}
	}
	return nil
}
