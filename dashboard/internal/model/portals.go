package model

// TitleFilter holds keyword lists for job title matching.
type TitleFilter struct {
	Positive       []string `yaml:"positive"`
	Negative       []string `yaml:"negative"`
	SeniorityBoost []string `yaml:"seniority_boost"`
}

// TrackedCompany is one entry in portals.yml tracked_companies.
type TrackedCompany struct {
	Name       string `yaml:"name"`
	CareersURL string `yaml:"careers_url"`
	API        string `yaml:"api"`
	ScanMethod string `yaml:"scan_method"`
	ScanQuery  string `yaml:"scan_query"`
	Notes      string `yaml:"notes"`
	Enabled    bool   `yaml:"enabled"`
}

// SearchQuery is one entry in portals.yml search_queries.
type SearchQuery struct {
	Name    string `yaml:"name"`
	Query   string `yaml:"query"`
	Enabled bool   `yaml:"enabled"`
}

// LocationFilter holds location allow/block lists.
type LocationFilter struct {
	AlwaysAllow []string `yaml:"always_allow"`
	Allow       []string `yaml:"allow"`
	Block       []string `yaml:"block"`
}

// PortalsConfig is the parsed representation of portals.yml.
type PortalsConfig struct {
	TitleFilter      TitleFilter      `yaml:"title_filter"`
	TrackedCompanies []TrackedCompany `yaml:"tracked_companies"`
	SearchQueries    []SearchQuery    `yaml:"search_queries"`
	LocationFilter   *LocationFilter  `yaml:"location_filter"`
}
