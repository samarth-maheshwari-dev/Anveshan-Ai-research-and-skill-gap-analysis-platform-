-- Fuller roadmaps (D-124): a description + "what to learn" topics per skill, where each required skill came from,
-- and role baselines — roadmap.sh-style skill lists for common roles, as data (no LLM, no tokens).

ALTER TABLE skill ADD COLUMN description text;
ALTER TABLE skill ADD COLUMN topics text[] NOT NULL DEFAULT '{}';

-- RESEARCH = backed by ≥ 1 finding of the run; ROLE_BASELINE = standard for the role (data below);
-- GENERAL = the model's general knowledge, not found in the sources (shown as "AI suggested")
ALTER TABLE target_skill ADD COLUMN origin text NOT NULL DEFAULT 'RESEARCH'
  CHECK (origin IN ('RESEARCH','ROLE_BASELINE','GENERAL'));

-- "authentication" was an alias of Web security; it is its own skill now
UPDATE skill SET aliases = array_remove(array_remove(aliases, 'authentication'), 'authorization')
 WHERE name = 'Web security';

INSERT INTO skill (name, aliases, category, is_soft, is_technical) VALUES
('Internet basics',     '{"how the internet works","http basics","dns","web fundamentals"}', 'CONCEPT', false, true),
('npm',                 '{"package managers","package manager","yarn","pnpm"}', 'TOOL', false, true),
('Responsive design',   '{"responsive web design","mobile-first design","media queries"}', 'FRONTEND', false, true),
('Web accessibility',   '{"accessibility","a11y","wcag"}', 'FRONTEND', false, true),
('Web performance',     '{"performance optimization","core web vitals","lighthouse"}', 'FRONTEND', false, true),
('Browser DevTools',    '{"devtools","chrome devtools","debugging"}', 'TOOL', false, true),
('Vite',                '{"module bundlers","webpack","bundlers"}', 'TOOL', false, true),
('Authentication',      '{"auth","authorization","jwt","oauth","session management"}', 'CONCEPT', false, true),
('Web deployment',      '{"deployment","hosting","vercel","netlify","render"}', 'DEVOPS', false, true),
('Message queues',      '{"kafka","rabbitmq","event streaming"}', 'CONCEPT', false, true),
('AI-assisted coding',  '{"ai tools","github copilot","copilot","cursor","claude code","ai coding assistants"}', 'TOOL', false, true),
('LLM APIs',            '{"llm integration","openai api","gemini api","generative ai","genai"}', 'CONCEPT', false, true),
('Prompt engineering',  '{"prompting"}', 'CONCEPT', false, true)
ON CONFLICT (name) DO NOTHING;

INSERT INTO skill_prerequisite (skill_id, requires_skill_id)
SELECT s.id, r.id FROM (VALUES
  ('HTML', 'Internet basics'),
  ('CSS', 'HTML'),
  ('JavaScript', 'HTML'),
  ('npm', 'JavaScript'),
  ('Vite', 'npm'),
  ('Responsive design', 'CSS'),
  ('Web accessibility', 'HTML'),
  ('Web performance', 'JavaScript'),
  ('Browser DevTools', 'JavaScript'),
  ('REST APIs', 'Internet basics'),
  ('Authentication', 'REST APIs'),
  ('Web deployment', 'Git'),
  ('LLM APIs', 'REST APIs'),
  ('Message queues', 'Microservices')
) AS p(skill, requires)
JOIN skill s ON s.name = p.skill
JOIN skill r ON r.name = p.requires
ON CONFLICT DO NOTHING;

-- descriptions and topics (what a learner should cover), roadmap.sh style
UPDATE skill AS s SET description = d.description, topics = d.topics FROM (VALUES
('Internet basics', 'How a page reaches your browser: requests, domains and servers.',
  '{"How the internet works","What is HTTP","Domain names and DNS","What is hosting","How browsers work"}'::text[]),
('HTML', 'The structure of every web page.',
  '{"Semantic tags","Forms and validation","Links and images","Tables and lists","SEO basics"}'),
('CSS', 'How web pages look: layout, colour and spacing.',
  '{"Selectors and the box model","Flexbox","CSS Grid","Positioning","Transitions and animations"}'),
('JavaScript', 'The language of the browser — makes pages interactive.',
  '{"Variables, types and functions","DOM manipulation","Events","Fetch API and async/await","ES6+ features","Modules"}'),
('TypeScript', 'JavaScript with types — catches mistakes before you run the code.',
  '{"Basic and union types","Interfaces and type aliases","Generics","Typing React components","tsconfig"}'),
('npm', 'Installs and manages the libraries your project uses.',
  '{"package.json","Installing and updating packages","Scripts","Semantic versioning","npm vs pnpm vs yarn"}'),
('Git', 'Tracks every change to your code and lets you work with others.',
  '{"commit, branch, merge","Pull requests on GitHub","Resolving conflicts",".gitignore","Good commit messages"}'),
('React', 'The most used library for building web interfaces from components.',
  '{"Components and JSX","Props and state","Hooks (useState, useEffect)","Lists and keys","Fetching data","Routing"}'),
('Next.js', 'A React framework for full websites: routing, server rendering, APIs.',
  '{"App Router","Server and Client Components","Data fetching","API routes","Deploying to Vercel"}'),
('Tailwind CSS', 'Utility classes to style quickly without writing CSS files.',
  '{"Utility classes","Responsive prefixes","Dark mode","Custom theme","Reusable components"}'),
('Responsive design', 'Pages that work on phones, tablets and laptops.',
  '{"Mobile-first","Media queries","Fluid layouts","Responsive images","Testing on devices"}'),
('Web accessibility', 'Making sites usable for everyone, including screen-reader users.',
  '{"Semantic HTML","Keyboard navigation","ARIA basics","Colour contrast","Alt text"}'),
('Web performance', 'Fast pages: load less, render quicker.',
  '{"Core Web Vitals","Lighthouse","Lazy loading","Caching","Code splitting"}'),
('Browser DevTools', 'Inspecting and debugging pages inside the browser.',
  '{"Elements panel","Console","Network tab","Breakpoints","Performance tab"}'),
('Vite', 'Bundles and serves your frontend code fast during development.',
  '{"Dev server","Build for production","Environment variables","Plugins"}'),
('Node.js', 'Runs JavaScript on the server.',
  '{"Modules","File system","Event loop","npm scripts","Building an HTTP server"}'),
('Express', 'A small Node.js framework for web servers and APIs.',
  '{"Routing","Middleware","Error handling","Request validation","Connecting a database"}'),
('REST APIs', 'How frontends and backends talk over HTTP.',
  '{"HTTP methods and status codes","Resource design","JSON","Pagination","Testing with Postman"}'),
('Authentication', 'Knowing who the user is and what they may do.',
  '{"Sessions vs JWT","Password hashing (bcrypt)","OAuth login (Google, GitHub)","Roles and permissions"}'),
('SQL', 'The language to store and query data in relational databases.',
  '{"SELECT, WHERE, ORDER BY","JOINs","GROUP BY","Indexes","Transactions"}'),
('PostgreSQL', 'A powerful open-source relational database.',
  '{"Tables and constraints","Indexes","JSON columns","Backups","Connecting from code"}'),
('MongoDB', 'A document database that stores JSON-like records.',
  '{"Documents and collections","CRUD","Indexes","Aggregation","Schema design"}'),
('Redis', 'An in-memory store for caching and fast counters.',
  '{"Keys and data types","Caching patterns","Expiry (TTL)","Rate limiting"}'),
('Database design', 'Planning tables so data stays correct and fast.',
  '{"ER diagrams","Normalization","Primary and foreign keys","One-to-many, many-to-many"}'),
('Unit testing', 'Code that checks your code still works.',
  '{"Writing a first test","Mocks","Test coverage","Testing APIs","Frontend tests (Vitest/Jest)"}'),
('Web security', 'Protecting users and data from common attacks.',
  '{"OWASP Top 10","HTTPS","CORS","XSS and CSRF","SQL injection"}'),
('Docker', 'Packages an app with everything it needs so it runs the same everywhere.',
  '{"Images and containers","Dockerfile","docker compose","Volumes","Ports and networks"}'),
('Web deployment', 'Putting your app on the internet.',
  '{"Static hosting (GitHub Pages, Netlify)","Vercel","Environment variables","Custom domains","Logs"}'),
('CI/CD', 'Tests and deploys your code automatically on every push.',
  '{"GitHub Actions","Running tests in CI","Build pipelines","Automatic deploys"}'),
('Linux', 'The operating system most servers run.',
  '{"Terminal basics","Files and permissions","Processes","SSH","Package managers"}'),
('Data structures and algorithms', 'Solving problems efficiently — asked in most interviews.',
  '{"Arrays and strings","Hash maps","Linked lists, stacks, queues","Trees and graphs","Sorting and searching","Big-O"}'),
('System design', 'Planning how a large app fits together.',
  '{"Client-server","Load balancing","Caching","Databases at scale","Queues"}'),
('Microservices', 'Splitting a big app into small services.',
  '{"Service boundaries","API gateway","Service communication","When not to use them"}'),
('Message queues', 'Services talking through events instead of direct calls.',
  '{"Producers and consumers","Kafka basics","RabbitMQ basics","Retries"}'),
('AI-assisted coding', 'Using AI tools to write, review and understand code faster — and checking their output.',
  '{"Copilot / Cursor / Claude Code","Reviewing AI code","Refactoring with AI","Generating tests and docs"}'),
('LLM APIs', 'Adding AI features to your own apps.',
  '{"Calling an LLM API","Prompts and system messages","Structured (JSON) output","Costs and rate limits","Streaming"}'),
('Prompt engineering', 'Asking AI models clearly to get reliable answers.',
  '{"Clear instructions","Examples (few-shot)","Output formats","Checking answers"}'),
('Java', 'A popular language for backend and Android.',
  '{"Syntax and types","Classes and objects","Collections","Exceptions","Streams"}'),
('Python', 'An easy-to-read language for scripting, backend and data.',
  '{"Syntax and types","Functions","Lists and dicts","Modules and pip","Virtual environments"}'),
('Spring Boot', 'The standard Java framework for backends.',
  '{"Controllers","Dependency injection","Spring Data JPA","Validation","Testing"}'),
('Object-oriented programming', 'Designing code with classes and objects.',
  '{"Encapsulation","Inheritance","Polymorphism","Abstraction","SOLID"}'),
('Excel', 'Spreadsheets for quick analysis.',
  '{"Formulas","Pivot tables","Lookups (XLOOKUP)","Charts","Data cleaning"}'),
('Statistics', 'Making sense of data honestly.',
  '{"Mean, median, spread","Distributions","Sampling","Hypothesis tests","Correlation vs causation"}'),
('Pandas', 'Python library to clean and analyse tables of data.',
  '{"DataFrames","Filtering","Group by","Joins","Missing values"}'),
('Power BI', 'Dashboards and reports from your data.',
  '{"Importing data","Data model","DAX basics","Visuals","Publishing"}'),
('Data analysis', 'Turning raw data into answers.',
  '{"Asking the right question","Cleaning data","Exploring","Visualising","Telling the story"}'),
('Problem solving', 'Breaking a problem down and finding a way through.',
  '{"Understand the problem","Break it down","Try, test, improve"}'),
('Communication', 'Explaining your work clearly to others.',
  '{"Writing clear READMEs","Explaining decisions","Asking good questions"}'),
('Teamwork', 'Working well with others on shared code.',
  '{"Code reviews","Sharing work","Giving and taking feedback"}')
) AS d(name, description, topics)
WHERE s.name = d.name;

-- Role baselines: what a role needs at entry level (level 1–5, priority 1–5). Matched by RoleKeys in code.
CREATE TABLE role_baseline (
  role_key       text NOT NULL CHECK (role_key IN ('FULL_STACK','FRONTEND','BACKEND','DATA_ANALYST')),
  skill_id       uuid NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  required_level smallint NOT NULL CHECK (required_level BETWEEN 1 AND 5),
  priority       smallint NOT NULL CHECK (priority BETWEEN 1 AND 5),
  PRIMARY KEY (role_key, skill_id)
);

INSERT INTO role_baseline (role_key, skill_id, required_level, priority)
SELECT b.role_key, s.id, b.lvl, b.prio FROM (VALUES
  ('FULL_STACK','Internet basics',2,4), ('FULL_STACK','HTML',3,5), ('FULL_STACK','CSS',3,5),
  ('FULL_STACK','JavaScript',4,5), ('FULL_STACK','TypeScript',3,4), ('FULL_STACK','npm',2,3),
  ('FULL_STACK','Git',3,5), ('FULL_STACK','React',3,5), ('FULL_STACK','Next.js',2,3),
  ('FULL_STACK','Tailwind CSS',2,3), ('FULL_STACK','Responsive design',3,4), ('FULL_STACK','Node.js',3,5),
  ('FULL_STACK','Express',3,4), ('FULL_STACK','REST APIs',3,5), ('FULL_STACK','Authentication',3,4),
  ('FULL_STACK','SQL',3,4), ('FULL_STACK','PostgreSQL',2,4), ('FULL_STACK','MongoDB',2,3),
  ('FULL_STACK','Unit testing',2,3), ('FULL_STACK','Web security',2,3), ('FULL_STACK','Docker',2,3),
  ('FULL_STACK','Web deployment',2,4), ('FULL_STACK','CI/CD',1,2), ('FULL_STACK','Linux',2,2),
  ('FULL_STACK','Data structures and algorithms',2,3), ('FULL_STACK','System design',1,2),
  ('FULL_STACK','AI-assisted coding',2,3), ('FULL_STACK','LLM APIs',2,2),
  ('FULL_STACK','Problem solving',3,4), ('FULL_STACK','Communication',3,3), ('FULL_STACK','Teamwork',3,3),

  ('FRONTEND','Internet basics',2,4), ('FRONTEND','HTML',4,5), ('FRONTEND','CSS',4,5),
  ('FRONTEND','JavaScript',4,5), ('FRONTEND','TypeScript',3,4), ('FRONTEND','npm',2,3), ('FRONTEND','Git',3,5),
  ('FRONTEND','React',3,5), ('FRONTEND','Next.js',2,3), ('FRONTEND','Tailwind CSS',2,3),
  ('FRONTEND','Responsive design',4,5), ('FRONTEND','Web accessibility',3,4), ('FRONTEND','Web performance',2,3),
  ('FRONTEND','Browser DevTools',3,3), ('FRONTEND','Vite',2,2), ('FRONTEND','Unit testing',2,3),
  ('FRONTEND','Web security',2,3), ('FRONTEND','Web deployment',2,3), ('FRONTEND','REST APIs',2,4),
  ('FRONTEND','AI-assisted coding',2,3), ('FRONTEND','Figma',2,2), ('FRONTEND','Communication',3,3),
  ('FRONTEND','Problem solving',3,4),

  ('BACKEND','Internet basics',3,4), ('BACKEND','Git',3,5), ('BACKEND','Linux',2,3), ('BACKEND','SQL',4,5),
  ('BACKEND','Database design',3,4), ('BACKEND','PostgreSQL',3,4), ('BACKEND','Redis',2,3),
  ('BACKEND','REST APIs',4,5), ('BACKEND','Authentication',3,5), ('BACKEND','Web security',3,4),
  ('BACKEND','Unit testing',3,4), ('BACKEND','Docker',3,4), ('BACKEND','CI/CD',2,3),
  ('BACKEND','Microservices',2,2), ('BACKEND','System design',2,3), ('BACKEND','Message queues',1,2),
  ('BACKEND','Data structures and algorithms',3,3), ('BACKEND','Multithreading',2,2),
  ('BACKEND','Web deployment',2,3), ('BACKEND','AI-assisted coding',2,2), ('BACKEND','LLM APIs',1,2),
  ('BACKEND','Problem solving',3,4), ('BACKEND','Communication',3,3),

  ('DATA_ANALYST','Excel',4,5), ('DATA_ANALYST','SQL',4,5), ('DATA_ANALYST','Statistics',3,5),
  ('DATA_ANALYST','Python',3,4), ('DATA_ANALYST','Pandas',3,4), ('DATA_ANALYST','NumPy',2,3),
  ('DATA_ANALYST','Data analysis',4,5), ('DATA_ANALYST','Power BI',3,4), ('DATA_ANALYST','Tableau',2,3),
  ('DATA_ANALYST','Database design',2,2), ('DATA_ANALYST','Machine learning',1,2), ('DATA_ANALYST','Git',2,2),
  ('DATA_ANALYST','AI-assisted coding',2,2), ('DATA_ANALYST','Communication',4,5),
  ('DATA_ANALYST','Problem solving',3,4)
) AS b(role_key, skill, lvl, prio)
JOIN skill s ON s.name = b.skill;
