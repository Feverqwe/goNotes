package internal

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
)

func TestNoteSyncAcrossHTTPAndMCP(t *testing.T) {
	router, service := newTestAPIRouter(t)
	ctx := t.Context()

	first, err := service.CreateNote(ctx, "One #initial", nil)
	if err != nil {
		t.Fatal(err)
	}
	second, err := service.CreateNote(ctx, "Two #initial", nil)
	if err != nil {
		t.Fatal(err)
	}
	migrateTestDB(t, service.DB)
	HandleMCP(router, service, "test-secret", "test")

	pull := func(versions []NoteSyncVersion) SyncNotesResult {
		t.Helper()
		data, err := json.Marshal(SyncNotesInput{Notes: versions})
		if err != nil {
			t.Fatal(err)
		}
		request := jsonAPIRequest(t, http.MethodPost, "/api/messages/sync", string(data))
		return decodeAPIResult[SyncNotesResult](t, callAPI(t, router, request))
	}

	base := pull(nil)
	if len(base.Notes) != 2 || len(base.DeletedIDs) != 0 {
		t.Fatalf("initial sync: %+v", base)
	}
	seed := base.Notes[0]
	if seed.ID != first.ID || seed.Content != first.Content || seed.CreatedAt != first.CreatedAt ||
		len(seed.Tags) != 1 || seed.Tags[0] != "initial" || seed.ETag == "" {
		t.Fatalf("migrated note: %+v", seed)
	}
	versions := []NoteSyncVersion{seed.NoteSyncVersion, base.Notes[1].NoteSyncVersion}
	if unchanged := pull(versions); len(unchanged.Notes) != 0 || len(unchanged.DeletedIDs) != 0 {
		t.Fatalf("sync returned unchanged notes: %+v", unchanged)
	}

	callMCP := func(name string, args any) *httptest.ResponseRecorder {
		t.Helper()
		data, err := json.Marshal(map[string]any{
			"jsonrpc": "2.0", "id": 1, "method": "tools/call",
			"params": map[string]any{"name": name, "arguments": args},
		})
		if err != nil {
			t.Fatal(err)
		}
		request := httptest.NewRequest(http.MethodPost, "/mcp", strings.NewReader(string(data)))
		request.Header.Set("Content-Type", "application/json")
		request.Header.Set("Accept", "application/json, text/event-stream")
		request.Header.Set("Authorization", "Bearer test-secret")
		request.Header.Set("MCP-Protocol-Version", "2025-06-18")
		response := callAPI(t, router, request)
		if response.Code != http.StatusOK || strings.Contains(response.Body.String(), `"isError":true`) {
			t.Fatalf("MCP %s: %d %s", name, response.Code, response.Body)
		}
		return response
	}

	callMCP("notes_set_archived", map[string]any{"ids": []int64{first.ID}, "archived": true})
	response := callMCP("notes_sync", SyncNotesInput{Notes: versions})
	var envelope struct {
		Result struct {
			StructuredContent SyncNotesResult `json:"structuredContent"`
		} `json:"result"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &envelope); err != nil {
		t.Fatal(err)
	}
	archived := envelope.Result.StructuredContent
	if len(archived.Notes) != 1 || len(archived.DeletedIDs) != 0 || archived.Notes[0].ID != first.ID ||
		archived.Notes[0].IsArchived != 1 || archived.Notes[0].UpdatedAt != seed.UpdatedAt ||
		archived.Notes[0].ETag == seed.ETag {
		t.Fatalf("MCP archive delta: %s", response.Body)
	}
	versions[0] = archived.Notes[0].NoteSyncVersion

	callMCP("notes_move_to_trash", map[string]any{"ids": []int64{first.ID}})
	trashed := pull(versions)
	if len(trashed.Notes) != 1 || len(trashed.DeletedIDs) != 0 || trashed.Notes[0].ID != first.ID ||
		trashed.Notes[0].IsDeleted != 1 {
		t.Fatalf("trash delta: %+v", trashed)
	}
	versions[0] = trashed.Notes[0].NoteSyncVersion

	response = callAPI(t, router, jsonAPIRequest(t, http.MethodPost, "/api/messages/delete-permanently",
		`{"ids":[`+strconv.FormatInt(first.ID, 10)+`]}`))
	decodeAPIResult[any](t, response)

	if err := service.MarkUsed(ctx, second.ID); err != nil {
		t.Fatal(err)
	}
	delta := pull(versions)
	if len(delta.DeletedIDs) != 1 || delta.DeletedIDs[0] != first.ID || len(delta.Notes) != 1 ||
		delta.Notes[0].ID != second.ID || delta.Notes[0].ETag == versions[1].ETag {
		t.Fatalf("combined deletion and update delta: %+v", delta)
	}

	migrateTestDB(t, service.DB)
	empty := pull([]NoteSyncVersion{delta.Notes[0].NoteSyncVersion})
	if len(empty.Notes) != 0 || len(empty.DeletedIDs) != 0 {
		t.Fatalf("restart repeated changes: %+v", empty)
	}
}
