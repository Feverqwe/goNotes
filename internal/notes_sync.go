package internal

import (
	"context"
	"database/sql"
	"encoding/json"
	"slices"
)

type NoteSyncVersion struct {
	ID   int64  `json:"id"`
	ETag string `json:"etag" jsonschema:"Version last returned for this note."`
}

type SyncNotesInput struct {
	Notes []NoteSyncVersion `json:"notes,omitempty" jsonschema:"IDs and versions of every note in the local copy. Omit for an empty copy."`
}

type SyncedNote struct {
	NoteSyncVersion
	Content    string   `json:"content"`
	CreatedAt  string   `json:"created_at"`
	UpdatedAt  string   `json:"updated_at"`
	IsArchived int      `json:"is_archived"`
	IsDeleted  int      `json:"is_deleted"`
	SortOrder  int      `json:"sort_order"`
	Color      string   `json:"color"`
	Tags       []string `json:"tags"`
}

type SyncNotesResult struct {
	Notes      []SyncedNote `json:"notes" jsonschema:"New and changed notes to upsert in the local copy"`
	DeletedIDs []int64      `json:"deleted_ids" jsonschema:"IDs to remove from the local copy"`
}

func (s *NotesService) SyncNotes(ctx context.Context, input SyncNotesInput) (SyncNotesResult, error) {
	known := make(map[int64]string, len(input.Notes))
	for _, note := range input.Notes {
		known[note.ID] = note.ETag
	}

	// Both queries use the same SQLite snapshot, including during concurrent edits.
	tx, err := s.DB.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return SyncNotesResult{}, err
	}
	defer tx.Rollback()

	changed, err := changedSyncNoteIDs(ctx, tx, known)
	if err != nil {
		return SyncNotesResult{}, err
	}

	result := SyncNotesResult{
		Notes:      make([]SyncedNote, 0, len(changed)),
		DeletedIDs: make([]int64, 0, len(known)),
	}
	for id := range known {
		result.DeletedIDs = append(result.DeletedIDs, id)
	}
	slices.Sort(result.DeletedIDs)

	if len(changed) == 0 {
		return result, nil
	}

	ids, err := json.Marshal(changed)
	if err != nil {
		return SyncNotesResult{}, err
	}
	rows, err := tx.QueryContext(ctx, `
		SELECT m.id, m.sync_version, COALESCE(m.content, ''), m.created_at, m.updated_at,
		       COALESCE(m.is_archived, 0), COALESCE(m.is_deleted, 0), COALESCE(m.sort_order, 0),
		       COALESCE(m.color, ''),
		       (SELECT json_group_array(t.name ORDER BY t.name)
		        FROM message_tags mt JOIN tags t ON mt.tag_id = t.id
		        WHERE mt.message_id = m.id)
		FROM json_each(?) changed
		JOIN messages m ON m.id = changed.value
		ORDER BY m.id`, string(ids))
	if err != nil {
		return SyncNotesResult{}, err
	}
	defer rows.Close()

	for rows.Next() {
		var note SyncedNote
		var tags string
		var createdAt, updatedAt sql.NullString
		if err := rows.Scan(
			&note.ID, &note.ETag, &note.Content, &createdAt, &updatedAt,
			&note.IsArchived, &note.IsDeleted, &note.SortOrder, &note.Color, &tags,
		); err != nil {
			return SyncNotesResult{}, err
		}
		if err := json.Unmarshal([]byte(tags), &note.Tags); err != nil {
			return SyncNotesResult{}, err
		}
		note.CreatedAt = createdAt.String
		note.UpdatedAt = updatedAt.String
		result.Notes = append(result.Notes, note)
	}
	return result, rows.Err()
}

// Remove IDs that still exist from known so that it contains only permanent deletions.
func changedSyncNoteIDs(ctx context.Context, tx *sql.Tx, known map[int64]string) ([]int64, error) {
	rows, err := tx.QueryContext(ctx, "SELECT id, sync_version FROM messages")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var changed []int64
	for rows.Next() {
		var id int64
		var version string
		if err := rows.Scan(&id, &version); err != nil {
			return nil, err
		}
		if old, exists := known[id]; !exists || old != version {
			changed = append(changed, id)
		}
		delete(known, id)
	}
	return changed, rows.Err()
}
