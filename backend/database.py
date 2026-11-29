import os, sqlite3, json
from pathlib import Path
from contextlib import contextmanager
DATA = Path(os.getenv('DATA_DIR', './data'))
DATA.mkdir(parents=True, exist_ok=True)
@contextmanager
def db():
    con = sqlite3.connect(DATA / 'planner.db')
    try:
        con.execute('CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, category TEXT, payload TEXT)')
        yield con
        con.commit()
    finally:
        con.close()
def save(con, category, item):
    con.execute('INSERT OR REPLACE INTO records VALUES (?,?,?)', (item['id'], category, json.dumps(item)))
def items(category):
    with db() as con:
        return [json.loads(r[0]) for r in con.execute('SELECT payload FROM records WHERE category=? ORDER BY rowid DESC', (category,))]
