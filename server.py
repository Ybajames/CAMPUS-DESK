"""Single-computer campus service desk. Run: python3 server.py."""
import json
import os
import tempfile
import threading
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get('CAMPUS_DESK_DATA', str(ROOT / 'data' / 'tickets.json')))
LOCK = threading.RLock()
USERS = [
    {'id': 'coordinator', 'name': 'Morgan Lee', 'role': 'coordinator'},
    {'id': 'requester-1', 'name': 'Padma Waiba', 'role': 'requester'},
    {'id': 'requester-2', 'name': 'Alex Johnson', 'role': 'requester'},
    {'id': 'tech-1', 'name': 'Jordan Davis', 'role': 'technician'},
    {'id': 'tech-2', 'name': 'Sam Rivera', 'role': 'technician'},
]
CATEGORIES = ['Hardware', 'Software', 'Network', 'Account access', 'Classroom technology', 'Other']
PRIORITIES = ['Low', 'Normal', 'High', 'Urgent']
TRANSITIONS = {
    'Submitted': ['Reviewed', 'Cancelled'], 'Reviewed': ['Assigned', 'Cancelled'],
    'Assigned': ['In Progress', 'Cancelled'], 'In Progress': ['Waiting', 'Resolved', 'Cancelled'],
    'Waiting': ['In Progress', 'Resolved', 'Cancelled'], 'Resolved': ['Closed', 'In Progress'],
    'Closed': [], 'Cancelled': [],
}

def now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')

def event(actor, message):
    return {'at': now(), 'actor': actor['name'], 'message': message}

def seed():
    examples = [
        ('Classroom projector won’t connect', 'The projector shows no signal when connected to the podium computer.', 'Hazel Hall', '204', 'Classroom technology', 'High', 'In Progress', 'tech-1', 'requester-1'),
        ('Unable to connect to campus Wi-Fi', 'My laptop disconnects from the campus network every few minutes.', 'Frederick Douglass Library', '120', 'Network', 'Normal', 'Submitted', None, 'requester-2'),
        ('Lab workstation will not start', 'The power light turns on, but the display remains blank.', 'Princess Anne Hall', '108', 'Hardware', 'High', 'Assigned', 'tech-2', 'requester-1'),
        ('Password reset assistance', 'I need help restoring access to my campus email account.', 'Student Services Center', '102', 'Account access', 'Normal', 'Waiting', 'tech-1', 'requester-2'),
        ('Software installation request', 'Please install the approved development tools for the programming lab.', 'Hazel Hall', '210', 'Software', 'Low', 'Reviewed', None, 'requester-1'),
        ('Printer queue is stuck', 'Documents remained in the print queue and the printer was not responding.', 'Frederick Douglass Library', '115', 'Hardware', 'Normal', 'Resolved', 'tech-2', 'requester-2'),
        ('Classroom audio restored', 'The classroom speakers were not producing sound.', 'Hazel Hall', '105', 'Classroom technology', 'Normal', 'Closed', 'tech-1', 'requester-1'),
    ]
    tickets = []
    for i, (title, desc, building, room, category, priority, status, tech, requester) in enumerate(examples, 1):
        tickets.append(dict(id=f'IT-{1000+i}', title=title, description=desc, building=building, room=room,
            computer='PC-07' if i == 3 else '', category=category, urgency=priority, priority=priority,
            status=status, technician=tech, requester=requester, created=now(), updated=now(),
            resolution='Cleared the queue, restarted the print service, and verified a test page.' if i == 6 else ('Reconnected the audio cable and verified playback.' if i == 7 else ''),
            notes=[], activity=[event(USERS[0], 'Sample request added for demonstration.')]))
    return {'tickets': tickets, 'next_id': 1008}

def save(data):
    DATA.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(dir=DATA.parent, suffix='.tmp')
    try:
        with os.fdopen(fd, 'w') as f:
            json.dump(data, f, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(name, DATA)
    finally:
        if os.path.exists(name):
            os.unlink(name)

def load():
    if not DATA.exists():
        save(seed())
    return json.loads(DATA.read_text())

def visible(ticket, user):
    return user['role'] == 'coordinator' or ticket['requester'] == user['id'] or (user['role'] == 'technician' and ticket['technician'] == user['id'])

def project(ticket, user):
    result = dict(ticket)
    if user['role'] == 'requester':
        result['notes'] = []
    elif user['role'] == 'technician':
        result['notes'] = [n for n in ticket['notes'] if n['kind'] == 'work']
    return result

def required(body, key, limit=200):
    value = body.get(key, '')
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > limit:
        raise ValueError(f'{key.capitalize()} is required (maximum {limit} characters).')
    return value.strip()

def choice(body, key, values):
    value = body.get(key)
    if value not in values:
        raise ValueError(f'Choose a valid {key}.')
    return value

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / 'static'), **kwargs)

    def reply(self, code, data):
        payload = json.dumps(data).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(payload)

    def user(self):
        user = next((u for u in USERS if u['id'] == self.headers.get('X-Demo-User')), None)
        if not user:
            raise PermissionError('Select a sample user to continue.')
        return user

    def do_GET(self):
        path = urlparse(self.path).path
        if path == '/api/bootstrap':
            self.reply(200, dict(users=USERS, categories=CATEGORIES, priorities=PRIORITIES, transitions=TRANSITIONS))
        elif path == '/api/tickets':
            try:
                user = self.user()
                with LOCK:
                    tickets = [project(t, user) for t in load()['tickets'] if visible(t, user)]
                self.reply(200, {'tickets': tickets})
            except PermissionError as e:
                self.reply(403, {'error': str(e)})
            except (OSError, ValueError):
                self.reply(500, {'error': 'Local data could not be read. Check the data file before continuing.'})
        elif path.startswith('/api/'):
            self.reply(404, {'error': 'Not found.'})
        else:
            super().do_GET()

    def do_POST(self):
        # Local prototype: reject cross-origin writes. Simulated identities are not authentication.
        origin = self.headers.get('Origin')
        if origin and origin != 'http://' + self.headers.get('Host', ''):
            return self.reply(403, {'error': 'Cross-origin requests are not allowed.'})
        try:
            user = self.user()
            size = int(self.headers.get('Content-Length', 0))
            if size < 1 or size > 20000:
                raise ValueError('Invalid request size.')
            body = json.loads(self.rfile.read(size))
            if not isinstance(body, dict):
                raise ValueError('Invalid request.')
            with LOCK:
                data = load()
                path = urlparse(self.path).path
                if path == '/api/tickets':
                    if user['role'] != 'requester':
                        raise PermissionError('Only requesters can submit requests.')
                    ticket = dict(id=f"IT-{data['next_id']}", title=required(body, 'title', 120),
                        description=required(body, 'description', 4000), building=required(body, 'building', 120),
                        room=required(body, 'room', 40), computer=str(body.get('computer', ''))[:60],
                        category=choice(body, 'category', CATEGORIES), urgency=choice(body, 'urgency', PRIORITIES),
                        priority='Normal', status='Submitted', technician=None, requester=user['id'],
                        created=now(), updated=now(), resolution='', notes=[], activity=[event(user, 'Request submitted.')])
                    data['next_id'] += 1
                    data['tickets'].append(ticket)
                elif path.startswith('/api/tickets/'):
                    ticket = next((t for t in data['tickets'] if t['id'] == path.split('/')[-1]), None)
                    if not ticket or not visible(ticket, user):
                        raise PermissionError('This request is not available to the selected user.')
                    action = body.get('action')
                    role = user['role']
                    if action == 'review':
                        if role != 'coordinator' or ticket['status'] in ['Closed', 'Cancelled', 'Resolved']:
                            raise PermissionError('This request cannot be reviewed.')
                        ticket['category'] = choice(body, 'category', CATEGORIES)
                        ticket['priority'] = choice(body, 'priority', PRIORITIES)
                        tech = body.get('technician') or None
                        if tech and tech not in [u['id'] for u in USERS if u['role'] == 'technician']:
                            raise ValueError('Select a valid technician.')
                        ticket['technician'] = tech
                        if ticket['status'] in ['Submitted', 'Reviewed', 'Assigned']:
                            ticket['status'] = 'Assigned' if tech else 'Reviewed'
                        elif not tech:
                            raise ValueError('Active requests must have an assigned technician.')
                        ticket['activity'].append(event(user, 'Classification, priority, and assignment updated.'))
                    elif action == 'status':
                        target = choice(body, 'status', TRANSITIONS)
                        allowed = TRANSITIONS[ticket['status']]
                        if role == 'requester':
                            allowed = (['Cancelled'] if ticket['status'] in ['Submitted', 'Reviewed', 'Assigned'] else []) + (['Closed', 'In Progress'] if ticket['status'] == 'Resolved' else [])
                        elif role == 'technician':
                            allowed = [s for s in allowed if s in ['In Progress', 'Waiting', 'Resolved']]
                        if target not in allowed or target in ['Reviewed', 'Assigned']:
                            raise ValueError('That status transition is not allowed. Use review and assignment controls when needed.')
                        if target == 'In Progress' and not ticket['technician']:
                            raise ValueError('Assign a technician before starting work.')
                        if target == 'Resolved':
                            ticket['resolution'] = required(body, 'resolution', 4000)
                        elif ticket['status'] == 'Resolved' and target == 'In Progress':
                            ticket['resolution'] = ''
                        ticket['activity'].append(event(user, f"Status changed from {ticket['status']} to {target}."))
                        ticket['status'] = target
                    elif action == 'note':
                        if role == 'requester' or ticket['status'] in ['Closed', 'Cancelled']:
                            raise PermissionError('Notes are available to staff on active requests.')
                        kind = 'internal' if role == 'coordinator' else 'work'
                        ticket['notes'].append(dict(kind=kind, text=required(body, 'text', 4000), author=user['name'], at=now()))
                    else:
                        raise ValueError('Unknown action.')
                    ticket['updated'] = now()
                else:
                    return self.reply(404, {'error': 'Not found.'})
                save(data)
                self.reply(200, {'ticket': project(ticket, user)})
        except PermissionError as e:
            self.reply(403, {'error': str(e)})
        except (ValueError, TypeError) as e:
            self.reply(400, {'error': str(e)})
        except OSError:
            self.reply(500, {'error': 'Could not save local data. Please try again.'})

if __name__ == '__main__':
    port = int(os.environ.get('PORT', '8765'))
    print(f'Campus Desk running at http://127.0.0.1:{port}', flush=True)
    ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
