# Campus Desk

An offline campus technology service request and work-order application for CSDP306. Built around the requirements in the Weeks 11–12 project report.

## Run

Requires Python 3.10 or newer. No packages, database service, or internet connection required.

```sh
cd campus-desk
python3 server.py
```

Open http://127.0.0.1:8765. Keep the terminal running; press Ctrl+C to stop.

On Windows, use `py server.py` if `python3` is unavailable. Set `PORT` to use another port. `CAMPUS_DESK_DATA` optionally selects another data file.

## Browser preview

Open `Campus_Desk_Preview.html` directly in your browser to review the interface without a server. This self-contained preview stores simulated records in browser storage; it does not write the Python application’s JSON file. Use **Switch role** to try each workspace. Regenerate it with `python3 build_preview.py` after interface changes.

## Features

- Simulated requester, technician, and coordinator workspaces with sample users.
- Requests with descriptions, buildings, rooms, optional computer numbers, categories, and requested urgency.
- Coordinator classification, priority selection, review, and technician assignment.
- Status workflow, final resolution notes, and activity history.
- Requesters see their own tickets; technicians see assigned tickets; coordinators see all tickets.
- Technician work notes are visible to staff; coordinator internal notes are visible only to coordinators. Requesters see status history and resolution notes.
- Search, status/category/priority/requester/technician filters, and CSV export of visible filtered records.
- Coordinator summaries by category, priority, technician, and status.
- Local JSON persistence with atomic writes; sample records initialize once on first run.
- Responsive layout, keyboard-accessible forms, and no external assets.

## Prototype scope

Identities are selected for demonstration, not authenticated. The server binds only to the local computer. This prototype is not suitable for real campus accounts, sensitive data, or internet deployment. Data lives in `data/tickets.json` and is excluded from Git. Back up that file to retain records. To reset the demo, stop the server, move the file elsewhere, and restart.

## Workflow decisions

Earlier project reports were not available. These rules make the described workflow concrete and should be verified against the final charter:

- Coordinators review a submitted request and may assign it in the same action. Without a technician it becomes Reviewed; with a technician it becomes Assigned.
- Assigned work starts as In Progress, may enter Waiting, and returns to In Progress or advances to Resolved.
- A nonempty final resolution is mandatory when resolving a request.
- Requesters may cancel their own Submitted, Reviewed, or Assigned requests, and close or reopen their Resolved requests.
- Technicians may start, pause, resume, and resolve assigned requests. Coordinators may also close or cancel requests.
- Closed and Cancelled requests are terminal. Reopening a resolved request clears the previous final resolution so it can be verified again.
- Priority defaults to Normal until the coordinator reviews it; requested urgency remains separate.
- Summary Open requests excludes Resolved, Closed, and Cancelled. Resolved & closed counts both successful completion stages.

## Structure

- `server.py`: standard-library HTTP server, permissions, transitions, and JSON storage.
- `static/index.html`: application shell and forms.
- `static/style.css`: responsive layout and component styles.
- `static/app.js`: views, filters, dialogs, role selection, and API calls.
- `tests/test_workflow.py`: integration tests using isolated temporary data.

## Verify

```sh
python3 -m unittest discover -s tests -v
```

The tests exercise HTTP handlers directly with isolated temporary data and do not modify demo records.
