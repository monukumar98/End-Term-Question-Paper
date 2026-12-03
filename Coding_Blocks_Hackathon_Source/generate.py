from html import escape
import json
from pathlib import Path
from string import Template

dist = Path('dist')
records = [block.strip().splitlines() for block in Path('problems.txt').read_text().split('\n~\n')]
cards = []
sections = ['What to build', 'Additional requirements', 'Suggested Spring Boot stack', 'Data model', 'Example API and event routes', 'Demo checklist']
for i, record in enumerate(records, 1):
    title, category, level, roles = record[0].split('|')
    title, category, level, roles, *content = map(escape, [title, category, level, roles, *record[1:]])
    description, *details = content
    body = ''.join(f'<dt>{label}</dt><dd>{value}</dd>' for label, value in zip(sections, details, strict=True))
    cards.append(f'''
      <article id="ps{i:02}" data-category="{category}">
        <div class="meta"><span>PS{i:02}</span><span>{category}</span></div>
        <h3>{title}</h3><p>{description}</p>
        <details><summary>View problem statement</summary>
          <div class="detail"><p><strong>Difficulty</strong> · {level}<br><strong>Roles</strong> · {roles}</p><dl>{body}</dl>
          <a class="share" href="#ps{i:02}">Link to this challenge</a></div>
        </details>
      </article>''')
form = 'https://forms.gle/e6qTXB8mcvGU1k9r6'
team_rows = []
for row in json.loads(Path('team-assignments.json').read_text()):
    team = row['team']
    project = row['project']
    members = escape(', '.join(row['members']))
    leader = escape(row['leader'])
    room = escape(str(row['room']))
    title = escape(records[project - 1][0].split('|')[0])
    team_rows.append(
        f'<tr><th scope="row">Team {team:02}</th><td>{members}</td><td>{leader}</td><td>{room}</td>'
        f'<td><a href="#ps{project:02}">PS{project:02} · {title}</a></td></tr>'
    )
html = Template(Path('page.html').read_text()).substitute(form=form, assignments='\n'.join(team_rows), cards='\n'.join(cards))
(dist/'index.html').write_text(html)
