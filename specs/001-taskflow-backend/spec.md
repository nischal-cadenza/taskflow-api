# Feature Specification: TaskFlow Task Management Backend

**Feature Branch**: `001-taskflow-backend`

**Created**: 2026-07-23

**Status**: Draft

**Input**: User description: "Build TaskFlow, a simplified Jira-style task-management backend for a public GitHub interview project. Users must be able to authenticate, create and manage projects, create tasks, assign tasks to members, change task status and priority, set due dates, add comments and labels, search and filter tasks, sort and paginate results, and view audit information. Support Admin and Member roles with appropriate permissions. The API must provide predictable responses, clear validation errors, realistic sample data, API documentation, health status, and a structure that allows a small frontend to be added later under src/web. Do not build the UI during this feature. The backend must be easy to run, test, demonstrate, and explain during a technical interview."

## Clarifications

### Session 2026-07-23

- Q: What scope must task listing/search/filtering support? → A: Per-project task
  lists plus one cross-project "assigned to me" view; no global task search.
- Q: What can an Admin do in projects they are not a member of? → A: Full
  participant — Admins bypass membership checks entirely and may view, manage, and
  author content (tasks, comments, labels) in any project.
- Q: How does a project owner find/reference users when adding members? → A: By the
  exact registered email address; non-Admins get no browsable user directory. Member
  names/emails are visible within shared projects.
- Q: How are tasks identified and referenced? → A: Plain opaque system-wide unique
  identifiers; no Jira-style per-project human-readable keys.
- Q: What sign-in abuse protection (brute-force/rate limiting) is in scope? → A:
  None in this feature, documented as out of scope — the running instance is a local
  interview demo; revisit before any public hosting.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Manage Projects and Tasks End-to-End (Priority: P1)

A user registers an account, signs in, creates a project, adds teammates as project
members, and manages work as tasks: creating them with a title, description, priority,
and due date, assigning them to members, and moving them through statuses from "To Do"
to "Done".

**Why this priority**: This is the core value of a task-management product and the
centerpiece of any interview demonstration. Without it, nothing else matters.

**Independent Test**: Can be fully tested by registering a user, creating a project with
a second member, creating a task, assigning it, updating its status/priority/due date,
and confirming each change is reflected when the task is read back.

**Acceptance Scenarios**:

1. **Given** no account exists for an email address, **When** a person registers with
   that email and a valid password and then signs in, **Then** they are authenticated
   and can access their own profile.
2. **Given** a signed-in user, **When** they create a project with a name, **Then** the
   project exists, they are its owner and a member, and it appears in their project list.
3. **Given** a project owner, **When** they add another registered user as a member by
   that user's exact email address, **Then** that user can see the project and its
   tasks.
4. **Given** a project member, **When** they create a task with only a title, **Then**
   the task is created with status "To Do", priority "Medium", no assignee, and no due
   date.
5. **Given** an existing task, **When** a project member assigns it to another member,
   changes its priority to "High", sets a due date, and moves it to "In Progress",
   **Then** reading the task back shows all four changes.
6. **Given** a task assigned to a member, **When** that member moves it to "Done",
   **Then** the task's status is "Done" and it is reflected in project task lists.
7. **Given** an unauthenticated visitor, **When** they attempt any project or task
   operation, **Then** the request is refused with a clear authentication error.

---

### User Story 2 - Role-Based Access Control (Priority: P2)

The system distinguishes Admins from Members. Admins are full participants everywhere:
they can view, manage, and author content in every project and manage every user's
role, without needing membership. Members work only within projects they own or belong
to. Every forbidden action is refused with a clear, consistent error.

**Why this priority**: A public interview project must demonstrate correct
authorization; a single privilege leak undermines the entire demonstration. It also
gates what every later story means by "allowed".

**Independent Test**: Can be tested by seeding one Admin and two Members, having one
Member create a private project, and verifying the second Member cannot see or modify
it while the Admin can; verifying role changes take effect; and verifying the last
Admin cannot be demoted.

**Acceptance Scenarios**:

1. **Given** a Member who does not belong to a project, **When** they attempt to view
   or modify that project or its tasks, **Then** the request is refused without
   revealing the project's contents or details.
2. **Given** an Admin who is not a member of a project, **When** they view it, modify
   its tasks, or author new content in it (a task, comment, or label), **Then** the
   operation succeeds exactly as it would for a member.
3. **Given** an Admin, **When** they promote a Member to Admin or demote an Admin to
   Member, **Then** the change takes effect for that user's next action.
4. **Given** only one Admin remains, **When** anyone attempts to demote that Admin,
   **Then** the request is refused with an explanatory error.
5. **Given** a project member who is not the owner, **When** they attempt to rename the
   project, change its membership, or delete it, **Then** the request is refused; only
   the owner or an Admin may do these things.
6. **Given** a Member, **When** they attempt to change another user's role, **Then**
   the request is refused.

---

### User Story 3 - Collaborate with Comments and Labels (Priority: P3)

Project members discuss work by commenting on tasks and organize it by creating named,
colored labels within a project and attaching them to tasks.

**Why this priority**: Comments and labels turn bare task records into a collaborative
tool and make the seeded demo data feel like a real team's board, but the product is
usable without them.

**Independent Test**: Can be tested by adding comments to a task from two different
members, editing and deleting one's own comment, creating labels, attaching and
detaching them from a task, and confirming label deletion removes the label from all
tasks.

**Acceptance Scenarios**:

1. **Given** a task in a project, **When** a member posts a comment, **Then** the
   comment appears in the task's comment list with its author and timestamp, oldest
   first.
2. **Given** a comment's author, **When** they edit or delete their own comment,
   **Then** the change is applied; an edited comment is marked as edited.
3. **Given** a comment by someone else, **When** a regular member attempts to edit or
   delete it, **Then** the request is refused; the project owner or an Admin may delete
   (but not edit) any comment.
4. **Given** a project, **When** a member creates a label with a name unique within
   that project, **Then** the label can be attached to any task in the same project.
5. **Given** a label attached to several tasks, **When** the label is deleted, **Then**
   it disappears from every task without altering the tasks otherwise.
6. **Given** a label name that already exists in the project, **When** a member creates
   a label with the same name, **Then** the request is refused with a clear message.

---

### User Story 4 - Find Work: Search, Filter, Sort, Paginate (Priority: P4)

Users locate tasks quickly within a project: free-text search across titles and
descriptions, filtering by status, priority, assignee, label, due-date range, and
overdue state, sorting by common fields in either direction, and paging through large
result sets with clear metadata. In addition, one cross-project "assigned to me" view
lists the caller's assigned tasks across all projects they can access, with the same
filtering, sorting, and pagination behavior.

**Why this priority**: Retrieval features are what make the seeded dataset demonstrable
at scale, but they depend on tasks, labels, and members already existing.

**Independent Test**: Can be tested against seeded data by issuing list queries with
each filter individually and in combination, verifying result correctness, ordering,
page sizes, and total counts.

**Acceptance Scenarios**:

1. **Given** a project with many tasks, **When** a member searches for a phrase, **Then**
   only tasks whose title or description contains that phrase (case-insensitive) are
   returned.
2. **Given** tasks in various states, **When** a member filters by status "In Progress"
   and priority "High", **Then** only tasks matching both conditions are returned.
3. **Given** tasks with due dates, **When** a member filters by a due-date range or by
   "overdue", **Then** only tasks due in that range — or past due and not "Done" — are
   returned.
4. **Given** any task list, **When** a member sorts by due date ascending, **Then**
   results are ordered accordingly, with tasks lacking a due date listed last.
5. **Given** more results than one page can hold, **When** a member requests page 2
   with a page size of 20, **Then** results 21–40 are returned along with the total
   count and page information.
6. **Given** a page number beyond the last page, **When** a member requests it, **Then**
   an empty list is returned with correct pagination metadata, not an error.
7. **Given** a member assigned tasks in two different projects, **When** they open the
   "assigned to me" view, **Then** their assigned tasks from both projects are returned
   together, and tasks from projects they cannot access never appear.

---

### User Story 5 - View Audit Information (Priority: P5)

Every meaningful change to a task — creation, field edits, status moves, assignment
changes, label changes — is recorded with who did it, when, and what changed. Project
members can view a task's full history.

**Why this priority**: Audit history demonstrates professional rigor and accountability
but is a read-only layer over changes the earlier stories already make.

**Independent Test**: Can be tested by performing a known sequence of task changes and
verifying the history lists each change in order with the correct actor, timestamp, and
old/new values.

**Acceptance Scenarios**:

1. **Given** a newly created task, **When** a member views its history, **Then** a
   creation entry shows who created it and when.
2. **Given** a task whose status, assignee, priority, and due date have each changed,
   **When** a member views its history, **Then** each change appears as a separate
   entry with actor, timestamp, the field changed, and its previous and new values.
3. **Given** any entity in the system, **When** it is read, **Then** its creation and
   last-modification timestamps are visible.
4. **Given** a non-member of the task's project, **When** they request the task's
   history, **Then** the request is refused.

---

### Edge Cases

- Assigning a task to a user who is not a member of its project is refused with a clear
  message.
- Adding a member by an email that matches no registered user, or adding a user who is
  already a member, is refused with a clear message.
- Removing a member from a project leaves their previously assigned tasks in place but
  unassigned; their comments and recorded history remain attributed to them.
- Deleting a project permanently removes its tasks, comments, labels, memberships, and
  task histories; the action is owner/Admin-only and irreversible.
- Setting a due date in the past is allowed (a task can already be overdue when
  recorded); "overdue" always means due date passed and status not "Done".
- Demoting the last remaining Admin is refused.
- Submitting an unknown status, priority, or sort field is refused with a message
  listing the allowed values.
- Requests for projects or tasks the user cannot access do not reveal whether the
  resource exists.
- Two members updating the same task at nearly the same time both succeed; the later
  write wins per field, and both changes appear in the task history.
- Search phrases matching nothing return an empty list, not an error.
- Text fields have documented maximum lengths; overlong input is refused with a
  field-level message.
- A comment or label operation referencing a task outside the label or comment's own
  project is refused.

## Requirements *(mandatory)*

### Functional Requirements

**Identity & Access**

- **FR-001**: The system MUST allow a person to register with a unique email address, a
  display name, and a password meeting a documented minimum strength (at least 8
  characters).
- **FR-002**: The system MUST allow a registered user to sign in with email and
  password and receive a proof of identity that authenticates their subsequent
  requests; the proof MUST expire after a documented period.
- **FR-003**: The system MUST refuse every project, task, comment, label, audit, and
  user-management operation for unauthenticated callers with a clear authentication
  error.
- **FR-004**: The system MUST support exactly two roles — Admin and Member — and MUST
  assign the Member role to newly registered users. Admins MUST be able to perform
  every action available to a project's members and its owner, in every project,
  without being a member; wherever this specification grants an ability to "project
  members" or "the owner", Admins are implicitly included.
- **FR-005**: Admins MUST be able to list all users and change any user's role; the
  system MUST refuse an operation that would leave zero Admins.
- **FR-006**: The system MUST never store or return passwords in a readable form.

**Projects & Membership**

- **FR-007**: Any authenticated user MUST be able to create a project with a required
  name and optional description, becoming its owner and first member.
- **FR-008**: Only a project's owner or an Admin MUST be able to edit its details, add
  or remove members, or delete it; deletion permanently removes all contained data
  (per Edge Cases). Members are added by their exact registered email address;
  non-Admins MUST have no way to browse or search the full user list.
- **FR-009**: Members MUST see only projects they belong to; Admins MUST see all
  projects; everyone else learns nothing about a project's existence or contents.
  Within a project, members MUST be able to see fellow members' display names and
  email addresses (needed to assign tasks and read comments).
- **FR-010**: Removing a member MUST unassign every task in that project currently
  assigned to them while preserving their comments and history entries.

**Tasks**

- **FR-011**: Project members MUST be able to create tasks in their projects with a
  required title and optional description, priority, due date, assignee, and labels.
- **FR-012**: Task status MUST be one of exactly: "To Do", "In Progress", "In Review",
  "Done"; new tasks start at "To Do"; any status may move directly to any other.
- **FR-013**: Task priority MUST be one of exactly: "Low", "Medium", "High",
  "Critical"; the default is "Medium".
- **FR-014**: A task's assignee MUST be a member of the task's project; tasks MAY be
  unassigned at any time.
- **FR-015**: Any member of a task's project MUST be able to update or delete the task
  (accountability is preserved by audit history).

**Comments**

- **FR-016**: Project members MUST be able to comment on tasks in their projects;
  comments carry author and timestamp and list oldest first.
- **FR-017**: Only a comment's author MUST be able to edit it (marked as edited); the
  author, the project owner, or an Admin MUST be able to delete it.

**Labels**

- **FR-018**: Project members MUST be able to create labels (name unique within the
  project, optional color), attach any number of them to tasks in the same project,
  and detach them.
- **FR-019**: Deleting a label MUST detach it from every task without other side
  effects.

**Search, Filtering, Sorting, Pagination**

- **FR-020**: The system MUST support listing a single project's tasks filtered by any
  combination of: status, priority, assignee, label, due-date range, and overdue
  state. Task listing is always scoped to one project, with exactly one exception: a
  cross-project "assigned to me" view returning the caller's assigned tasks from all
  projects they can access, supporting the same filters, sorting, and pagination.
  There is no global task search beyond that view.
- **FR-021**: The system MUST support case-insensitive free-text search across task
  titles and descriptions, combinable with all filters.
- **FR-022**: The system MUST support sorting task lists by creation date, due date,
  priority, or title, ascending or descending, defaulting to newest first; tasks
  without a due date sort last when sorting by due date.
- **FR-023**: All list responses MUST be paginated with a requestable page and page
  size (default 20, maximum 100) and MUST include total count and page metadata.

**Audit**

- **FR-024**: The system MUST record every task creation and every change to a task's
  title, description, status, priority, assignee, due date, and labels as a history
  entry containing the actor, the moment of change, the field, and its previous and
  new values.
- **FR-025**: Project members MUST be able to view a task's full history in
  chronological order; non-members MUST be refused.
- **FR-026**: Every user-visible record MUST expose its creation and last-modification
  timestamps.

**System Qualities**

- **FR-027**: Every validation failure MUST identify each offending field with a
  human-readable message; every error response MUST follow one consistent, documented
  shape across the entire API.
- **FR-028**: The system MUST ship with realistic seeded sample data — including at
  least one Admin, several Members, multiple projects, and enough varied tasks,
  labels, and comments to demonstrate every capability including pagination —
  loadable on demand and safe to re-run.
- **FR-029**: The system MUST provide browsable, always-current API documentation
  covering every operation, its inputs, and its responses.
- **FR-030**: The system MUST expose a health status that reports whether the service
  and its data store are operational, accessible without authentication.
- **FR-031**: The backend MUST remain fully usable and demonstrable without any user
  interface, and MUST NOT include one in this feature; the repository layout MUST
  leave room for a small web client to be added later without reorganizing the
  backend.

### Key Entities

- **User**: A person with credentials, display name, email, and a system-wide role
  (Admin or Member). Authors comments, performs audited actions, owns projects.
- **Project**: A named container for work with an owner, a description, and a set of
  members. Everything else lives inside exactly one project.
- **Project Membership**: The link stating that a user belongs to a project; gates all
  access to the project's contents.
- **Task**: A unit of work in a project: title, description, status, priority,
  optional due date, optional assignee (a member), attached labels, comments, and
  history. Identified by a single opaque system-wide unique identifier; there are no
  human-readable per-project task keys.
- **Comment**: A member's timestamped remark on a task; editable by its author,
  deletable by author, project owner, or Admin.
- **Label**: A named, optionally colored tag scoped to a project; attachable to many
  tasks in that project.
- **Task Activity**: One immutable history entry for a task: actor, timestamp, field
  changed, previous value, new value.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time evaluator following only the project documentation can go
  from a fresh checkout to a running system with sample data in under 10 minutes.
- **SC-002**: 100% of the capabilities in this specification can be exercised through
  the published API documentation alone, without reading source code.
- **SC-003**: 100% of invalid submissions are answered with messages naming every
  offending field, and all errors across the system share one documented shape.
- **SC-004**: With the seeded dataset (at least 200 tasks), any search, filter, or
  list request returns in under 1 second.
- **SC-005**: 100% of attempted actions outside a user's permissions are refused, and
  no request ever reveals data from a project the caller cannot access.
- **SC-006**: Immediately after any task change, the change is visible in that task's
  history with the correct actor and old/new values — with zero missed changes across
  a full demonstration run.
- **SC-007**: A complete interview demonstration — sign in, create a project, add a
  member, create and assign a task, move it to "Done", and show its history — can be
  performed in under 3 minutes using only documented examples.

## Assumptions

- Registration is open: anyone may self-register and becomes a Member. The seeded
  sample data provides the initial Admin account.
- Roles are system-wide (Admin, Member) combined with per-project membership; there
  are no per-project role tiers. The project creator is its single, permanent owner.
- Within a project, all members share equal task rights (create, edit, delete,
  assign); accountability comes from audit history rather than finer-grained
  permissions. Project settings and membership are owner/Admin-only.
- Status and priority sets are fixed as listed in FR-012/FR-013; custom workflows are
  intentionally excluded to keep the system explainable.
- Concurrent edits resolve as last-write-wins per field; audit history records both
  writes. No locking or conflict-resolution workflow is provided.
- Deletions are permanent (no recycle bin or soft delete); destructive scope is stated
  in Edge Cases.
- No email verification, password reset, or outbound notifications of any kind; those
  require external services out of scope for an interview project.
- All user-facing text is English.
- Seeded data is fictional but realistic (plausible names, dates around the current
  date, varied statuses/priorities) and sized to make pagination and search meaningful
  (at least 200 tasks across at least 3 projects and 6 users).
- The reserved location for the future web client is `src/web`, per the project
  owner's stated repository convention; this feature only guarantees that space
  remains available and builds nothing there.

## Out of Scope

- Any user interface, including a demo frontend (explicitly excluded by the request).
- File attachments, subtasks, epics, sprints, boards, or time tracking.
- Custom statuses, custom priorities, or configurable workflows.
- Jira-style human-readable task keys (e.g., "TF-42"); tasks use plain identifiers.
- Multiple organizations/tenants or cross-project task moves.
- Email flows (verification, password reset, invitations) and notifications.
- Third-party sign-in (social login, single sign-on).
- Real-time updates, reporting dashboards, data export, and localization.
- User deactivation or deletion (role changes are the only user administration).
- Sign-in throttling, account lockout, and API rate limiting — the running instance
  is a local interview demo; this decision must be revisited before any public
  hosting.
