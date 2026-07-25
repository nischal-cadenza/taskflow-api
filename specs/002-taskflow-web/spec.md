# Feature Specification: TaskFlow Web Client

**Feature Branch**: `002-taskflow-web`

**Created**: 2026-07-24

**Status**: Draft

**Input**: User description: "Build a polished web client for TaskFlow inside the existing
public repository under src/web. The application must let users sign in using the existing
authentication API, view available projects, open a project workspace, view tasks as a
visually strong Kanban board or organized list, search and filter tasks, change task status
when permitted, create and edit tasks, and open a task detail panel containing its
description, assignee, priority, status, due date, labels, comments, and available audit
information. The experience must be responsive, accessible, fast, and suitable for a live
technical-interview demonstration. Include thoughtful loading, empty, error, unauthorized,
expired-session, validation, and confirmation states. Do not add administrative screens or
features that are not supported by the existing API. Keep the frontend focused enough to
demonstrate in approximately ten minutes while still appearing like a professionally
designed product."

## Clarifications

### Session 2026-07-24

- Q: How should the Kanban board present itself on narrow/mobile screens (~360 px)? →
  A: Swipeable single-column board — one full-width status column visible at a time,
  with swipe or equivalent tab navigation between the four statuses; status moves on
  mobile use the non-drag control already required by FR-015.
- Q: How should the client handle session expiry (60-minute sessions, exact expiry
  moment known at sign-in, no extension capability)? → A: Reactively only — expiry is
  discovered when the platform rejects an action; no pre-expiry warnings or proactive
  sign-out timers. The client then follows FR-004 (explain, route to sign-in, return
  to prior location).
- Q: How should the status filter behave in the board view, given columns already
  express status and the platform accepts one status value per query? → A: Uniform
  filter set in both views; while a status filter is active the board presents only
  the matching status column, with the active filter clearly indicated and clearable
  in one step.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign In and Survey the Workspace (Priority: P1)

A team member opens the TaskFlow web client, signs in with their existing credentials,
sees the projects available to them, opens one, and views its tasks on a visually strong
board grouped by the four workflow statuses (To Do, In Progress, In Review, Done), with
an organized list presentation available as an alternative view. When finished, they sign
out.

**Why this priority**: This is the demonstration spine — authentication plus read access
to real project data. Every other story builds on it, and it alone already proves the
client works against the live platform.

**Independent Test**: Using a seeded demo account, sign in, open a populated project, and
confirm tasks appear grouped by status with correct card details; switch to the list
view; sign out and confirm protected screens are no longer reachable.

**Acceptance Scenarios**:

1. **Given** a registered user on the sign-in screen, **When** they submit valid
   credentials, **Then** they land on a projects overview showing the projects available
   to them (name, description, owner) and their own identity is visible on screen.
2. **Given** a user on the sign-in screen, **When** they submit incorrect credentials,
   **Then** a plain-language message explains sign-in failed, nothing else is revealed,
   and they may retry immediately.
3. **Given** a signed-in user on the projects overview, **When** they open a project,
   **Then** the workspace shows the project's name and description and its tasks grouped
   in four status columns — To Do, In Progress, In Review, Done — with a visible task
   count per column.
4. **Given** a task with a due date before today whose status is not Done, **When** it is
   displayed anywhere, **Then** it carries a clearly visible overdue indication.
5. **Given** the board view, **When** the user switches to the list view, **Then** the
   same tasks appear as an organized list with the same key facts, and the chosen view
   remains in effect while they stay signed in.
6. **Given** a signed-out visitor who follows a link to a screen inside the application,
   **When** the screen requires a session, **Then** they are taken to sign-in first and,
   after signing in successfully, arrive at the screen they originally requested.
7. **Given** a signed-in user, **When** they sign out, **Then** they return to the
   sign-in screen and no application screen or data is reachable until they sign in
   again.

---

### User Story 2 - Find and Triage Tasks (Priority: P2)

A project participant locates specific tasks using search and filters (status, priority,
assignee, label, due-date window, overdue-only), sorts the list view, and moves tasks
between statuses directly on the board — the core day-to-day triage loop, and the most
visually compelling part of a live demonstration.

**Why this priority**: Search, filtering, and direct status changes are the interactions
that make the client feel like a real product rather than a data viewer, and they
exercise the platform's richest read and write capabilities.

**Independent Test**: In a seeded project, search for a known keyword, stack two filters,
confirm the result set and counts are correct, clear filters, then move a task from
To Do to In Review and confirm the change survives a full reload.

**Acceptance Scenarios**:

1. **Given** a populated workspace, **When** the user types a search term, **Then** only
   tasks whose title or description contains the term (case-insensitive) remain visible,
   with a visible result count.
2. **Given** a populated workspace, **When** the user applies several filters together
   (e.g., priority High and overdue-only), **Then** only tasks matching all of them
   remain, every active filter is visibly listed, and each can be removed individually or
   all at once.
3. **Given** an applied search or filter set with no matches, **When** results are shown,
   **Then** a designed empty state explains no tasks match and offers to clear the
   filters — it is visually distinct from an error.
4. **Given** the board view, **When** the user moves a task card from one status column
   to another, **Then** the card appears in the target column immediately, the change is
   saved, and it persists after reloading the application.
5. **Given** a user who cannot or prefers not to use a pointer, **When** they change a
   task's status, **Then** an equivalent non-drag control (available via keyboard)
   accomplishes the same move.
6. **Given** a status change that cannot be saved (e.g., connection lost), **When** the
   failure occurs, **Then** the card returns to its original column and a plain-language
   message explains the change was not saved, with the option to try again.
7. **Given** the list view, **When** the user sorts by due date ascending, **Then** tasks
   order from nearest due date onward and tasks without a due date appear last.

---

### User Story 3 - Inspect a Task in Detail (Priority: P3)

A project participant opens a task's detail panel from the board or list and sees
everything the platform knows about it: description, status, priority, assignee, due
date, labels, its comment thread, and its audit history (who changed what, when, with
before and after values). They join the conversation by adding a comment, may edit their
own comments, and may delete comments where their role allows.

**Why this priority**: The detail panel proves data depth — comments, attribution, and a
real audit trail — and demonstrates the permission model in a way reviewers can see.

**Independent Test**: Open a seeded task that has comments and history; verify every
field, the comment thread order and "edited" markers, and the audit entries; add a
comment and edit it; confirm edit controls never appear on another person's comment.

**Acceptance Scenarios**:

1. **Given** any task card or list row, **When** the user opens it, **Then** a detail
   panel presents title, description, status, priority, assignee, due date (with overdue
   indication when applicable), labels, and creation/last-update times.
2. **Given** a task with no description, no assignee, or no due date, **When** the detail
   panel renders, **Then** each absent value is presented deliberately (e.g.,
   "No description", "Unassigned", "No due date") — never as a blank or broken area.
3. **Given** a task with comments, **When** the thread renders, **Then** comments appear
   oldest first with author name and time, and any comment altered since posting carries
   an "edited" marker.
4. **Given** the detail panel, **When** the user submits a new comment, **Then** it
   appears at the end of the thread attributed to them without leaving the panel.
5. **Given** the comment thread, **When** the user views their own comment, **Then** an
   edit control is available; **When** they view someone else's, **Then** no edit control
   is offered.
6. **Given** a comment the user is allowed to remove (their own, or another's when they
   are the project owner or an administrator), **When** they choose to delete it,
   **Then** the action requires explicit confirmation before the comment disappears.
7. **Given** a task with recorded history, **When** the user views the audit section,
   **Then** entries appear in time order showing the actor, the moment, and what changed
   — creation, each field change with old and new values, and label additions/removals.
8. **Given** a task with more comments or audit entries than are initially shown,
   **When** the user asks for more, **Then** older entries load without losing their
   place in the panel.

---

### User Story 4 - Create and Edit Tasks (Priority: P4)

A project participant creates a new task — title required; description, priority, due
date, assignee, and labels optional — and edits any of those fields on existing tasks,
including clearing the due date or unassigning. They can also delete a task after an
explicit confirmation.

**Why this priority**: Completes the full lifecycle story and showcases validation and
confirmation behavior; it depends on the views from earlier stories to show its results.

**Independent Test**: Create a task with only a title and confirm it appears in To Do
with Medium priority; edit several fields and confirm the audit trail gains an entry per
changed field; delete it with confirmation and confirm it disappears from all views.

**Acceptance Scenarios**:

1. **Given** the task creation form, **When** the user submits only a title, **Then** the
   task is created in status To Do with priority Medium and appears in the workspace
   immediately.
2. **Given** the creation or edit form, **When** the title is missing or exceeds the
   platform's documented length limit, **Then** the problem is shown next to the field in
   plain language and nothing is saved until it is corrected.
3. **Given** the creation or edit form, **When** the user picks an assignee, **Then** the
   choices offered are exactly the members of the current project; **When** they pick
   labels, **Then** the choices are exactly that project's labels.
4. **Given** an existing task, **When** the user edits several fields and saves, **Then**
   the changes are reflected in the board, list, and detail panel, and the task's audit
   history records each changed field.
5. **Given** an existing task with a due date and assignee, **When** the user clears
   them, **Then** the task shows "No due date" and "Unassigned" afterwards.
6. **Given** a form with unsaved changes, **When** the user tries to leave or close it,
   **Then** they are asked to confirm before their input is discarded.
7. **Given** an existing task, **When** the user chooses to delete it, **Then** a
   confirmation names the task and warns the action is permanent; only after confirming
   does the task disappear from every view, and its detail panel closes if open.

---

### User Story 5 - Trust the Client When Things Go Wrong (Priority: P5)

A user whose session has expired, who follows a dead or inaccessible link, or who hits a
service interruption is never faced with a broken screen: the client explains what
happened in plain language, protects unsaved input where possible, and offers a way
forward — signing back in and returning to where they were, retrying, or navigating back
to safety.

**Why this priority**: Resilience states are what make the client feel professionally
built, and several are explicitly requested; they are last only because every earlier
story must exist for these states to attach to.

**Independent Test**: Force an expired session mid-use and confirm the notice,
re-sign-in, and return-to-place behavior; open an address for a task that does not exist
or is not accessible and confirm the "not available" screen; interrupt connectivity
during a load and confirm the retryable error state.

**Acceptance Scenarios**:

1. **Given** a signed-in user whose session has expired, **When** they next act, **Then**
   they are told their session ended, are taken to sign-in, and after signing in again
   they return to the screen they were on.
2. **Given** any address pointing to a project or task that does not exist or is not
   accessible to the user, **When** it is opened, **Then** a single friendly "not
   available" screen appears with a path back to the projects overview — without
   revealing whether the item exists.
3. **Given** the service is unreachable while a screen loads, **When** the failure is
   detected, **Then** the screen shows a plain-language error state with a retry action,
   and retrying after the service returns succeeds without a full restart.
4. **Given** a save that fails for any reason, **When** the failure is reported, **Then**
   the user's input is still present in the form and the message says what to do next —
   input is never silently lost.
5. **Given** any screen that is fetching data (projects, board, list, detail, comments,
   audit), **When** loading takes perceptible time, **Then** a purposeful loading
   presentation appears in place of the content — never a blank screen.
6. **Given** a user with no projects, or a project with no tasks, or an empty status
   column, or a task with no comments or history, **When** that emptiness is displayed,
   **Then** a designed empty state explains it and, where sensible, invites the natural
   next action (e.g., create the first task).

---

### Edge Cases

- A project holds more tasks than one retrieval returns: every view communicates that
  more exist and provides a way to load them; counts remain truthful.
- A task is edited or deleted by someone else while the user is viewing or editing it:
  concurrent field edits resolve per the platform's rule (each field keeps the most
  recent change); acting on a deleted task produces the "not available" treatment and
  the stale item leaves the view — never a broken panel.
- The user is removed from a project mid-session: their next action on it produces the
  "not available" treatment and they are guided back to the projects overview.
- Very long titles, descriptions, or label names: text is truncated gracefully where
  space is limited, the full value remains accessible, and no layout breaks.
- A task carries many labels: cards show a bounded number with a "+N more" affordance;
  the detail panel shows all.
- Rapid successive status moves: each change is saved in order and the final on-screen
  arrangement matches what was saved.
- Overdue marking is date-based using the platform's calendar day; a task due "today" is
  not overdue, and the indication is consistent wherever the task appears.
- An already-signed-in user who opens the sign-in screen is taken to their projects
  overview instead.
- The browser is reloaded mid-session: within the session's validity window the user
  stays signed in and returns to the same screen via its address.

## Requirements *(mandatory)*

### Functional Requirements

**Access & Session**

- **FR-001**: The client MUST let a user sign in with their existing TaskFlow email and
  password, and MUST show a plain-language failure message for wrong credentials
  without revealing anything further.
- **FR-002**: Every screen except sign-in MUST require a valid session; a signed-out
  visit to a protected address MUST route through sign-in and then continue to the
  originally requested screen.
- **FR-003**: A session MUST survive a browser reload within its validity window, and an
  explicit sign-out MUST end it and return the user to sign-in.
- **FR-004**: Session expiry is handled reactively: when the platform rejects an action
  because the session has expired or is invalid, the client MUST inform the user, route
  them to sign-in, and return them to their prior location after they sign in again.
  The client MUST NOT run pre-expiry warnings or proactive sign-out timers — signing in
  again is the platform's only recovery, and the reactive path is the sole expiry
  mechanism. Session credentials MUST never appear in page addresses.
- **FR-005**: The signed-in user's name MUST be visible in the application frame, with a
  sign-out control always reachable.

**Projects**

- **FR-006**: The client MUST list the projects available to the signed-in user under
  the platform's visibility rules (participants see their projects; administrators see
  all), showing each project's name, description, and owner.
- **FR-007**: Opening a project MUST lead to its workspace; each project and task MUST
  have a stable, shareable address that honors access rules.

**Workspace Views**

- **FR-008**: The workspace MUST present tasks on a board of exactly the four platform
  statuses — To Do, In Progress, In Review, Done — with a per-column task count.
- **FR-009**: Each task card MUST show title, priority, due date with overdue
  indication, assignee (or unassigned), and labels, with graceful overflow handling.
- **FR-010**: An organized list presentation of the same tasks MUST be available,
  sortable by creation date (default, newest first), due date, priority, and title;
  due-date ordering places tasks without a due date last.
- **FR-011**: The user's chosen view (board or list) MUST remain in effect for the rest
  of their session.

**Search & Filtering**

- **FR-012**: The client MUST offer case-insensitive search over task titles and
  descriptions within the open project.
- **FR-013**: The client MUST offer filters for status, priority, assignee, label,
  due-date range, and overdue-only. Each filter dimension accepts a single selection —
  matching the platform's filtering capability — and dimensions combine freely with
  each other and with search. The same filter set behaves identically in board and
  list views; while a status filter is active, the board presents only the matching
  status column, clearly indicating the active filter with a one-step way to clear
  it. Active filters MUST be visible, individually removable, and clearable all at
  once.
- **FR-014**: An empty result from search or filtering MUST show a designed empty state
  with a clear-filters action, visually distinct from any error.

**Task Changes**

- **FR-015**: A project participant MUST be able to move any visible task to any of the
  four statuses directly from the board, from the list, and from the detail panel; the
  platform permits any status-to-status move.
- **FR-016**: Status moves MUST be reflected immediately, saved, and durable across
  reloads; a failed save MUST visibly restore the previous status and explain what
  happened, offering a retry.
- **FR-017**: The client MUST support creating a task with a required title and optional
  description, priority, due date, assignee, and labels; platform defaults (status
  To Do, priority Medium) apply and MUST be visible in the form.
- **FR-018**: The client MUST support editing a task's title, description, status,
  priority, due date, assignee, and labels, including clearing the due date and
  unassigning. Saving an edit MUST affect only the fields the user actually changed:
  the platform merges changes field by field (most recent change per field wins, no
  conflict errors exist), so untouched fields — including another person's concurrent
  changes to them — are preserved.
- **FR-019**: Assignee choices MUST be limited to the current project's members, and
  label choices to the current project's labels.
- **FR-020**: Forms MUST validate before submission against the platform's documented
  rules (e.g., title required and length-limited, description and comment length
  limits, due date format) and MUST present any platform-reported violation next to the
  offending field in plain language.
- **FR-021**: Deleting a task MUST require an explicit confirmation that names the task
  and states the action is permanent; abandoning a form with unsaved changes MUST
  require a discard confirmation.

**Task Detail, Comments & Audit**

- **FR-022**: A task detail panel MUST be openable from any view and MUST present
  description, status, priority, assignee, due date with overdue indication, labels,
  and creation/last-update times, presenting absent values deliberately.
- **FR-023**: The detail panel MUST show the task's comments oldest first with author
  and time, marking edited comments; the user MUST be able to add a comment, edit only
  their own comments, and delete comments only where the platform allows (author,
  project owner, or administrator), with confirmation before deletion.
- **FR-024**: The detail panel MUST show the task's audit history in time order —
  creation, each field change with old and new values, and label additions and removals
  — each entry attributed to its actor with a timestamp; history is read-only.
- **FR-025**: Comment and audit lists MUST support loading further entries when more
  exist than are first shown.

**Permissions & Concealment**

- **FR-026**: The client MUST NOT offer actions the platform would refuse for the
  current user (e.g., editing another person's comment); where an action is shown but
  contextually unavailable, it MUST be visibly disabled with an accessible reason.
- **FR-027**: If the platform refuses an action anyway, the client MUST surface a
  plain-language explanation and remain fully usable — refusals never produce a broken
  or half-updated screen.
- **FR-028**: Missing and inaccessible resources MUST be indistinguishable in the
  client, presented as a single "not available" experience with a route back to the
  projects overview.

**States, Quality & Boundaries**

- **FR-029**: Every data-bearing screen MUST implement all three of: a purposeful
  loading presentation, a designed empty state, and a plain-language error state with a
  retry where retrying is meaningful. Raw technical error text MUST never be shown.
- **FR-030**: The client MUST be fully usable from small-phone width (~360 px) through
  desktop widths with no horizontal page scrolling. On narrow screens the board becomes
  a swipeable single-column presentation: one full-width status column at a time, with
  swipe or equivalent tab navigation across the four statuses and the current column
  clearly indicated; status moves on narrow screens use the non-drag control of
  FR-015.
- **FR-031**: Every interactive element MUST be reachable and operable by keyboard with
  a visible focus indication; content MUST use meaningful structure for assistive
  technologies; motion MUST respect a user's reduced-motion preference.
- **FR-032**: When a collection exceeds what one retrieval returns, the client MUST say
  so and offer to load more; displayed counts MUST reflect the true totals reported by
  the platform.
- **FR-033**: The client MUST NOT include administrative screens (user administration,
  role management) or any control for a capability the platform does not provide; every
  interactive affordance MUST map to a documented platform capability.

### Key Entities

- **User / Session**: The signed-in identity — display name, email, and role (Member or
  Admin). The role and project relationships determine what is visible and editable.
- **Project**: A named container for work — name, description, owner, members. The unit
  of navigation: users work inside one project workspace at a time.
- **Task**: The central item — title, optional description, status (To Do, In Progress,
  In Review, Done), priority (Low, Medium, High, Critical), optional due date with a
  derived overdue flag, optional assignee (a project member), and attached labels.
- **Label**: A project-scoped tag with a name and optional color, attachable to that
  project's tasks.
- **Comment**: A dated remark on a task by a project participant, editable by its author
  (marked as edited), removable by author, project owner, or administrator.
- **Audit entry**: An immutable record of a task event — creation, a single field's
  change with old and new values, or a label addition/removal — with actor and moment.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Starting from the sign-in screen with seeded demo credentials, a user
  reaches a populated project board in at most 3 interactions, with no step's wait
  exceeding 2 seconds at demo data volume.
- **SC-002**: The full demonstration narrative — sign in, browse projects, open a
  workspace, search and filter, move a task across the board, open its detail, add a
  comment, create a task, edit it, delete it with confirmation, and sign out — is
  performable end-to-end in under 10 minutes by a presenter narrating as they go.
- **SC-003**: At demo data volume (~250 tasks across projects), search, filtering, view
  switching, and status moves each reflect on screen within 1 second.
- **SC-004**: The complete demonstration narrative of SC-002 can be performed using only
  a keyboard, and 100% of interactive elements show a visible focus indication when
  reached that way.
- **SC-005**: All five user stories are completable on a 360 px-wide viewport without
  horizontal page scrolling and without any loss of capability.
- **SC-006**: A state inventory covering every data-bearing screen (projects overview,
  board, list, detail panel, comment thread, audit section, and every form) documents
  its loading, empty, and error states, and each can be demonstrated on demand; no
  screen ever shows raw technical error text.
- **SC-007**: After a forced session expiry mid-use, the user is back at their prior
  screen within 2 interactions of re-entering credentials, with no data shown from the
  ended session and no broken intermediate screen.
- **SC-008**: A capability audit of the finished client against the platform's
  documented feature set finds zero interactive affordances without a backing platform
  capability, and zero administrative screens.
- **SC-009**: Reloading the browser at any point mid-session returns the user to the
  same screen, still signed in (within session validity), within 2 seconds at demo
  data volume.

## Out of Scope

The platform supports some of these today; they are excluded deliberately to keep the
client a focused, ten-minute demonstration. None may gain UI in this feature.

- Account registration / sign-up screens (demo uses existing seeded accounts).
- Administrative screens of any kind: user directory, role management.
- Project lifecycle management: creating, renaming, or deleting projects; adding or
  removing members.
- Label management: creating or deleting label definitions (applying existing labels to
  tasks is in scope).
- The cross-project "assigned to me" view (supported by the platform; deferred).
- User profile viewing/editing beyond showing the signed-in identity.
- Anything the platform does not provide, including: real-time multi-user updates,
  notifications, mentions, attachments, threaded comments, task ordering within a
  column, bulk operations, undo, and offline use.

## Assumptions

- **Both views, board primary**: The description offers "Kanban board or organized
  list"; this specification includes both, with the board as the default and a list
  alternative, because the platform's sorting capabilities are only meaningfully
  demonstrable in a list.
- **Comment participation included**: The detail panel requirement names comments as
  content; adding a comment, editing one's own, and permission-gated deletion are
  included because they are fully supported and demonstrate the permission model — the
  strongest live proof of "when permitted".
- **Task deletion included**: Requested confirmation states need a genuinely destructive
  action; task deletion (supported by the platform) completes the create–edit–delete
  lifecycle.
- **"When permitted" follows platform rules**: Anyone who can see a project can create
  and edit its tasks and change any task's status; comment editing is author-only;
  comment deletion is author/project-owner/administrator; administrators have full
  access everywhere. The client mirrors these rules rather than defining its own.
- **Demo data**: Demonstrations run against the platform's seeded dataset (8 users
  including 1 administrator, 4 projects, ~240 tasks with all statuses and priorities,
  comments, and history; documented fictional demo credentials).
- **Session lifetime**: The platform issues 60-minute sessions (its configured default)
  with no extension or renewal capability; the client handles expiry reactively per
  FR-004 and User Story 5. A 10-minute demonstration fits comfortably inside one
  session.
- **Language and browsers**: The interface is English-only and targets current versions
  of the major evergreen browsers on desktop and mobile-width screens.
- **Overdue semantics** follow the platform: due date earlier than the current calendar
  day (platform's clock) and status not Done.
