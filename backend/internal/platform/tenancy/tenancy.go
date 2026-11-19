// Package tenancy carries "which brand is this request for" through a request.
//
// Only authentication middleware calls WithTenant, after it has checked the
// session or API key. Everything else reads it with TenantID. Database code
// never takes a tenant ID as a parameter, so a handler cannot accidentally
// pass one taken from the URL or the request body.
package tenancy

import (
	"context"

	"github.com/google/uuid"
)

type ctxKey struct{}

// WithTenant returns a context for work done on behalf of one brand.
func WithTenant(ctx context.Context, tenantID uuid.UUID) context.Context {
	return context.WithValue(ctx, ctxKey{}, tenantID)
}

// TenantID reports the brand this context acts for. A missing or zero ID is "none".
func TenantID(ctx context.Context) (uuid.UUID, bool) {
	id, ok := ctx.Value(ctxKey{}).(uuid.UUID)
	return id, ok && id != uuid.Nil
}
