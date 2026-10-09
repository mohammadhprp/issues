package model

import "time"

// UserDTO is the API representation of a user.
type UserDTO struct {
	ID           string    `json:"id"`
	Email        string    `json:"email"`
	Name         string    `json:"name"`
	AvatarURL    *string   `json:"avatar_url"`
	Timezone     string    `json:"timezone"`
	IsSuperAdmin bool      `json:"is_super_admin"`
	CreatedAt    time.Time `json:"created_at"`
}

// DTO converts a user to its API representation.
func (u *User) DTO() UserDTO {
	return UserDTO{
		ID:           u.ID,
		Email:        u.Email,
		Name:         u.Name,
		AvatarURL:    u.AvatarURL,
		Timezone:     u.Timezone,
		IsSuperAdmin: u.IsSuperAdmin,
		CreatedAt:    u.CreatedAt,
	}
}

// PublicUser is a lightweight user reference used in lists and cards.
type PublicUser struct {
	ID        string  `json:"id"`
	Name      string  `json:"name"`
	AvatarURL *string `json:"avatar_url"`
}

// Public converts a user to a lightweight reference.
func (u *User) Public() PublicUser {
	return PublicUser{ID: u.ID, Name: u.Name, AvatarURL: u.AvatarURL}
}

// NewPublicUser builds a reference from raw fields.
func NewPublicUser(id string, name string, avatar *string) PublicUser {
	return PublicUser{ID: id, Name: name, AvatarURL: avatar}
}

// WorkspaceDTO is the API representation of a workspace, including the caller's role.
type WorkspaceDTO struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Slug        string    `json:"slug"`
	Description *string   `json:"description"`
	Icon        *string   `json:"icon"`
	OwnerID     string    `json:"owner_id"`
	Role        string    `json:"role"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// WorkspaceWithRole is the raw row shape for workspace membership queries.
type WorkspaceWithRole struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Slug        string    `json:"slug"`
	Description *string   `json:"description"`
	Icon        *string   `json:"icon"`
	OwnerID     string    `json:"owner_id"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
	Role        string    `json:"role"`
}

// DTO converts the row to the API representation.
func (w WorkspaceWithRole) DTO() WorkspaceDTO {
	return WorkspaceDTO{
		ID: w.ID, Name: w.Name, Slug: w.Slug, Description: w.Description,
		Icon: w.Icon, OwnerID: w.OwnerID, Role: w.Role,
		CreatedAt: w.CreatedAt, UpdatedAt: w.UpdatedAt,
	}
}

// MemberDTO is a workspace member with its user profile.
type MemberDTO struct {
	ID        string    `json:"id"`
	UserID    string    `json:"user_id"`
	Email     string    `json:"email"`
	Name      string    `json:"name"`
	AvatarURL *string   `json:"avatar_url"`
	Role      string    `json:"role"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"created_at"`
}
