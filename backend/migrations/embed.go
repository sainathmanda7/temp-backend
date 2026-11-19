// Package migrations holds every database change, in order, compiled into the
// binary so the server and its schema can never be shipped out of step.
//
// Rules:
//   - Never edit a migration after it has been committed. Add a new one.
//   - One sequence for all modules; each file is prefixed with its number and module.
//   - Every table that holds a brand's data enables and forces row-level security
//     (a test fails the build otherwise; see internal/platform/db).
package migrations

import "embed"

//go:embed *.sql
var FS embed.FS
