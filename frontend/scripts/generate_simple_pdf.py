from fpdf import FPDF

class SimplePDF(FPDF):
    def __init__(self):
        super().__init__()
        self.set_auto_page_break(auto=True, margin=20)
    
    def header(self):
        if self.page_no() > 1:
            self.set_font('Helvetica', 'I', 8)
            self.cell(0, 5, 'Netrix AI - Simple Explanation for Everyone', align='C')
            self.ln(8)
    
    def footer(self):
        self.set_y(-15)
        self.set_font('Helvetica', 'I', 8)
        self.cell(0, 10, f'Page {self.page_no()}/{{nb}}', align='C')
    
    def chapter_title(self, title):
        self.set_font('Helvetica', 'B', 18)
        self.set_fill_color(14, 23, 42)
        self.set_text_color(255, 255, 255)
        self.cell(0, 14, f'  {title}', fill=True, new_x="LMARGIN", new_y="NEXT")
        self.set_text_color(0, 0, 0)
        self.ln(6)
    
    def section_title(self, title):
        self.set_font('Helvetica', 'B', 14)
        self.set_text_color(14, 165, 233)
        self.cell(0, 10, title, new_x="LMARGIN", new_y="NEXT")
        self.set_text_color(0, 0, 0)
        self.ln(3)
    
    def body_text(self, text):
        self.set_font('Helvetica', '', 11)
        self.multi_cell(0, 6, text)
        self.ln(3)
    
    def bullet_point(self, text, indent=10):
        self.set_font('Helvetica', '', 11)
        x = self.get_x()
        self.set_x(x + indent)
        self.cell(5, 6, '-')
        self.multi_cell(0, 6, text)
        self.ln(1)
    
    def simple_note(self, text):
        self.set_font('Helvetica', 'I', 11)
        self.set_text_color(100, 116, 139)
        self.set_fill_color(241, 245, 249)
        self.multi_cell(0, 6, f'Simple words: {text}', fill=True)
        self.set_text_color(0, 0, 0)
        self.ln(3)

    def example_box(self, text):
        self.set_font('Helvetica', '', 10)
        self.set_fill_color(240, 253, 244)
        self.set_text_color(22, 101, 52)
        self.multi_cell(0, 5, text, fill=True)
        self.set_text_color(0, 0, 0)
        self.ln(3)

    def benefit_box(self, text):
        self.set_font('Helvetica', 'B', 11)
        self.set_fill_color(255, 243, 224)
        self.set_text_color(180, 83, 9)
        self.multi_cell(0, 6, text, fill=True)
        self.set_text_color(0, 0, 0)
        self.ln(3)


pdf = SimplePDF()
pdf.alias_nb_pages()
pdf.set_margins(20, 20, 20)

# ===== COVER PAGE =====
pdf.add_page()
pdf.ln(35)
pdf.set_font('Helvetica', 'B', 36)
pdf.set_text_color(14, 23, 42)
pdf.cell(0, 20, 'Netrix AI', align='C', new_x="LMARGIN", new_y="NEXT")
pdf.set_font('Helvetica', '', 18)
pdf.set_text_color(14, 165, 233)
pdf.cell(0, 12, 'Connecting Networks. Predicting Risks.', align='C', new_x="LMARGIN", new_y="NEXT")
pdf.ln(15)
pdf.set_font('Helvetica', '', 14)
pdf.set_text_color(100, 116, 139)
pdf.cell(0, 10, 'Simple Explanation for Non-Technical People', align='C', new_x="LMARGIN", new_y="NEXT")
pdf.cell(0, 10, 'A to Z - How It Works & Why It Matters', align='C', new_x="LMARGIN", new_y="NEXT")
pdf.ln(25)
pdf.set_font('Helvetica', 'I', 11)
pdf.set_text_color(148, 163, 184)
pdf.cell(0, 10, 'No coding knowledge needed to understand this', align='C', new_x="LMARGIN", new_y="NEXT")
pdf.cell(0, 10, 'Version 1.0 | December 2024', align='C', new_x="LMARGIN", new_y="NEXT")
pdf.set_text_color(0, 0, 0)

# ===== TABLE OF CONTENTS =====
pdf.add_page()
pdf.chapter_title('WHAT YOU WILL LEARN')
pdf.ln(5)

toc_items = [
    ('1.', 'What Problem Does Netrix AI Solve?'),
    ('2.', 'The Big Idea - Explained Simply'),
    ('3.', 'How It Works - Step by Step'),
    ('4.', 'What You Actually See on Screen'),
    ('5.', 'Real-Life Example: A Day with Netrix AI'),
    ('6.', 'Why This Matters - The Benefits'),
    ('7.', 'How It Keeps You Safe'),
    ('8.', 'What Makes It Different'),
    ('9.', 'Who Can Use This'),
    ('10.', 'Questions You Might Have'),
]

for num, title in toc_items:
    pdf.set_font('Helvetica', '', 12)
    pdf.cell(0, 10, f'{num}  {title}', new_x="LMARGIN", new_y="NEXT")

# ===== 1. PROBLEM =====
pdf.add_page()
pdf.chapter_title('1. WHAT PROBLEM DOES NETRIX AI SOLVE?')

pdf.section_title('The Problem in Plain Words')
pdf.body_text('Imagine you own a big office building with hundreds of rooms. Each room has computers, servers, printers - all connected by wires. Now imagine a thief gets into ONE room. Can they walk to other rooms? Which rooms are most important to protect? Which doors should you lock first?')

pdf.body_text('Today, most companies have NO clear map of this. They have thousands of alerts from security tools, but nobody knows: "If hackers get in HERE, where can they go NEXT?"')

pdf.section_title('What Happens Without Netrix AI?')
pdf.bullet_point('Security teams drown in alerts - 10,000+ per day, most are noise')
pdf.bullet_point('No map of how systems connect - blind spots everywhere')
pdf.bullet_point('React AFTER breach happens - too late, damage done')
pdf.bullet_point('Expensive tools (millions per year) that only big companies afford')
pdf.bullet_point('Complex tools need PhD-level experts to operate')

pdf.simple_note('Socho: tumhare ghar mein 50 kamre hain, ek chor ghusa. Tumhe nahi pata woh agla kaunse kamre ja sakta. Netrix AI wo map banata hai.')

# ===== 2. BIG IDEA =====
pdf.add_page()
pdf.chapter_title('2. THE BIG IDEA - EXPLAINED SIMPLY')

pdf.section_title('Core Concept: Network as a Map')
pdf.body_text('Netrix AI takes your entire computer network - all computers, servers, databases, firewalls, cloud services - and draws them as a MAP.')

pdf.bullet_point('Each device = a DOT (called a "node")')
pdf.bullet_point('Each connection = a LINE (called an "edge")')
pdf.bullet_point('The whole thing = a GRAPH (mathematical term)')

pdf.section_title('Why Graph?')
pdf.body_text('Graphs are mathematical structures that let us CALCULATE things:')
pdf.bullet_point('Which dots have the MOST lines? (Most connected = biggest risk)')
pdf.bullet_point('Which dots are BRIDGES between areas? (Cut them, network splits)')
pdf.bullet_point('Shortest path from Entry to Crown Jewels? (How hackers move)')
pdf.bullet_point('If we lock THIS door, how much safer? (Before/After math)')

pdf.simple_note('Graph = dots + lines. Math on graphs = answers to security questions.')

pdf.section_title('The Three Pillars')
pdf.bullet_point('1. GRAPH THEORY - Map the network as dots and lines')
pdf.bullet_point('2. MATHEMATICS - Calculate risk, paths, importance using formulas')
pdf.bullet_point('3. AI EXPLANATION - Translate math into plain English for humans')

pdf.benefit_box('KEY INSIGHT: Math does the heavy lifting. AI just explains the results in simple words.')

# ===== 3. HOW IT WORKS =====
pdf.add_page()
pdf.chapter_title('3. HOW IT WORKS - STEP BY STEP')

pdf.section_title('Step 1: Feed the Network Data')
pdf.body_text('You give Netrix AI a list of your devices and how they connect. For demo, we use a fake company network with 21 devices and 32 connections.')

pdf.example_box('Example Input:\n- WS-Finance-01 (workstation) connects to FW-Internal (firewall)\n- Admin-Root (admin account) has full access to SRV-DC-01 (server)\n- DB-Prod-01 (database) exposed directly to internet\n... 21 devices total')

pdf.section_title('Step 2: Build the Graph')
pdf.body_text('Netrix AI builds a mathematical graph (using NetworkX library):')
pdf.bullet_point('Each device becomes a NODE with properties: type, importance, vulnerability, permissions')
pdf.bullet_point('Each connection becomes an EDGE with: type, trust level, weight (danger score)')

pdf.section_title('Step 3: Run the Math (4 Key Calculations)')
pdf.body_text('The engine calculates FOUR centrality scores for EVERY node:')

pdf.bullet_point('DEGREE CENTRALITY: "How many direct connections?" More connections = bigger attack surface')
pdf.bullet_point('BETWEENNESS CENTRALITY: "How often does traffic pass through this?" High = bottleneck, critical path')
pdf.bullet_point('CLOSENESS CENTRALITY: "How fast can this reach others?" High = quick lateral movement')
pdf.bullet_point('EIGENVECTOR CENTRALITY: "Connected to important nodes?" High = influential by association')

pdf.simple_note('Centrality = importance score. Jaise social network mein - kaun kitna connected hai, kaun bridge hai.')

pdf.section_title('Step 4: Calculate Risk Score (The Formula)')
pdf.body_text('Each node gets a RISK SCORE (0-100) using this weighted formula:')

pdf.example_box('RISK = 30% Vulnerability + 25% Criticality + 20% Accessibility + 15% Privilege + 10% Impact\n\nAll normalized 0-100\n\nCategories:\n- LOW (0-24)\n- MEDIUM (25-49)\n- HIGH (50-74)\n- CRITICAL (75+)')

pdf.section_title('Step 5: Find Attack Paths')
pdf.body_text('You pick: "If hackers start HERE (entry), can they reach THERE (target)?"')
pdf.bullet_point('Converts graph to undirected (hackers move both ways)')
pdf.bullet_point('Finds ALL possible paths (up to 10 hops)')
pdf.bullet_point('Calculates COST of each path (sum of edge weights)')
pdf.bullet_point('Lower cost = MORE DANGEROUS path')
pdf.bullet_point('Returns top 3 paths with details')

pdf.section_title('Step 6: Simulate Defenses (What-If)')
pdf.body_text('You can test: "What if I isolate this node?" or "What if I add a firewall here?"')
pdf.bullet_point('Creates a COPY of the network')
pdf.bullet_point('Applies your defense change')
pdf.bullet_point('Recalculates ALL math from scratch')
pdf.bullet_point('Shows BEFORE vs AFTER comparison')
pdf.bullet_point('Shows risk reduction percentage')

pdf.section_title('Step 7: AI Explains in Plain English')
pdf.body_text('You ask: "Why is Admin-Root high risk?"')
pdf.bullet_point('AI receives the MATH RESULTS (not raw data)')
pdf.bullet_point('AI explains using actual numbers: "Degree 0.20, Betweenness 0.45..."')
pdf.bullet_point('Never makes up vulnerabilities - only explains what math found')
pdf.bullet_point('Cites sources: "Graph calculations", "Risk model", "Topology"')

pdf.simple_note('Math engine = brain. AI = translator. Human = decision maker.')

# ===== 4. WHAT YOU SEE =====
pdf.add_page()
pdf.chapter_title('4. WHAT YOU ACTUALLY SEE ON SCREEN')

pdf.section_title('7 Pages in the App (Left Sidebar)')

pdf.bullet_point('1. OVERVIEW - Dashboard with big numbers: 21 assets, 32 connections, 6 high-risk, health score 58.6%. Pie charts, bar charts.')

pdf.bullet_point('2. NETWORK EXPLORER - Interactive map. Dots = devices, lines = connections. Click any dot -> see details: risk score, centrality, IP, connections. Search, filter by risk/type. Zoom, pan, drag.')

pdf.bullet_point('3. ATTACK PATH SIMULATOR - Pick entry + target -> see 3 paths with cost, length, risk. Click "Simulate Defenses" tab -> pick node/edge -> apply isolation/firewall/permission reduction -> see before/after comparison.')

pdf.bullet_point('4. RISK ANALYTICS - Charts: centrality bar graphs, risk vs centrality scatter plot. See which nodes are both high-risk AND high-centrality (dangerous combo).')

pdf.bullet_point('5. AI INTELLIGENCE - Chat interface. Ask questions. Get math-backed answers with sources. Suggested questions provided.')

pdf.bullet_point('6. REPORTS - One-click professional security report (markdown). Executive summary, findings, recommendations. Downloadable.')

pdf.bullet_point('7. SETTINGS - Dark/Light theme. AI provider: Mock (free, offline), Gemini (cloud), Ollama (local).')

pdf.simple_note('Sab kuch visual hai. Koi code likhne ki zaroorat nahi. Point, click, dekh, samajh.')

# ===== 5. REAL-LIFE EXAMPLE =====
pdf.add_page()
pdf.chapter_title('5. REAL-LIFE EXAMPLE: A DAY WITH NETRIX AI')

pdf.section_title('Meet Priya - Security Analyst at a Mid-Size Company')
pdf.body_text('Priya logs into Netrix AI at 9 AM. Her company has 200+ devices across office, cloud, and remote workers.')

pdf.section_title('9:00 AM - Dashboard Check')
pdf.body_text('Dashboard shows: 200 assets, 450 connections, 12 critical-risk, 28 high-risk. Overall health: 42%. "Yikes," she thinks. "Worse than last week."')

pdf.section_title('9:15 AM - Network Explorer')
pdf.body_text('She opens the graph. Filters "Critical" risk. Three red dots light up: DB-Prod (database), Admin-SA (service account), VPN-Gateway. She clicks DB-Prod. Degree centrality: 0.34 (high). Betweenness: 0.52 (very high). It connects to 15 other systems. "This is our crown jewel AND a bridge," she notes.')

pdf.section_title('9:30 AM - Attack Path Analysis')
pdf.body_text('She picks Entry: "Contractor-Laptop" (compromised vendor device) -> Target: "DB-Prod". Netrix shows 4 paths. Path 1: Contractor-Laptop -> VPN-Gateway -> App-Server -> DB-Prod. Cost: 7.2 (low = dangerous). Path goes through App-Server which has HIGH risk (67).')

pdf.section_title('9:45 AM - Simulate Defense')
pdf.body_text('She tests: "What if we isolate App-Server from DB-Prod?" Adds "Restrict Connection" control. Runs simulation. Result: Average risk drops 3.2%. Critical nodes: 12 -> 9. Paths to DB-Prod: 4 -> 1 (longer, costlier). "Worth doing," she decides.')

pdf.section_title('10:00 AM - AI Explanation')
pdf.body_text('She asks AI: "Why is App-Server so critical?" AI replies: "App-Server has Betweenness 0.48 - it sits on 48% of all shortest paths. It connects VPN, Database, and Admin systems. Degree 0.31 - 12 direct connections. Risk factors: Vulnerability 60, Criticality 85, Privilege 70. This node warrants immediate segmentation."')

pdf.section_title('10:15 AM - Generate Report')
pdf.body_text('One click -> professional markdown report. She sends to CISO: "Here\'s our risk posture, top 3 attack paths, and 5 priority fixes with projected risk reduction."')

pdf.section_title('10:30 AM - Action Taken')
pdf.body_text('Team implements firewall rule between App-Server and DB-Prod. Next day dashboard: Health 42% -> 51%. Critical nodes 12 -> 9. Measurable improvement.')

pdf.benefit_box('RESULT: Priya went from "drowning in alerts" to "focused, measurable risk reduction in 90 minutes."')

# ===== 6. BENEFITS =====
pdf.add_page()
pdf.chapter_title('6. WHY THIS MATTERS - THE BENEFITS')

pdf.section_title('For Security Teams')
pdf.bullet_point('SEE the invisible - Visual map of how everything connects')
pdf.bullet_point('PRIORITIZE ruthlessly - Math tells you what to fix FIRST')
pdf.bullet_point('TEST before implement - Simulate defenses, see impact before spending money')
pdf.bullet_point('COMMUNICATE clearly - AI explanations for management/non-tech stakeholders')
pdf.bullet_point('MEASURE progress - Before/after numbers prove ROI')

pdf.section_title('For Management / CISO')
pdf.bullet_point('Single pane of glass - One dashboard, not 10 tools')
pdf.bullet_point('Business language - "Risk reduced 15%" not "CVSS scores patched"')
pdf.bullet_point('Cost effective - Fraction of enterprise tool cost')
pdf.bullet_point('No vendor lock-in - Open source, your data, your infrastructure')

pdf.section_title('For Developers / IT')
pdf.bullet_point('Understand blast radius - "If this server falls, what else goes?"')
pdf.bullet_point('Design secure architecture - See bottlenecks before they exist')
pdf.bullet_point('Learn graph thinking - Skill that transfers to many domains')

pdf.section_title('For Students / Learners')
pdf.bullet_point('Hands-on graph theory - See math applied to real problems')
pdf.bullet_point('Cybersecurity portfolio project - Impressive, working, explainable')
pdf.bullet_point('Open source - Study the code, contribute, learn')

pdf.simple_note('Netrix AI = Math-powered X-ray vision for your network. Dikhta hai kahan khatra hai, kaise fix karna hai, aur kitna fayda hoga.')

# ===== 7. SAFETY =====
pdf.add_page()
pdf.chapter_title('7. HOW IT KEEPS YOU SAFE')

pdf.section_title('Defensive Only - No Hacking Tools')
pdf.body_text('Netrix AI is PURELY DEFENSIVE. It does NOT:')
pdf.bullet_point('Scan real networks without permission')
pdf.bullet_point('Exploit vulnerabilities')
pdf.bullet_point('Steal credentials')
pdf.bullet_point('Run malware')
pdf.bullet_point('Attack anything')

pdf.body_text('It ONLY:')
pdf.bullet_point('Analyzes data YOU provide (or demo data)')
pdf.bullet_point('Calculates mathematical risk on a COPY')
pdf.bullet_point('Simulates defenses on a COPY')
pdf.bullet_point('Shows you results to make decisions')

pdf.section_title('AI Safety Guards')
pdf.bullet_point('NEVER fabricates vulnerabilities - only explains math results')
pdf.bullet_point('NEVER claims "attack happened" just because path exists')
pdf.bullet_point('CLEARLY labels: "Theoretical path based on topology"')
pdf.bullet_point('CITES sources for every claim')
pdf.bullet_point('GRACEFULLY falls back to local AI if cloud API fails')

pdf.section_title('Data Privacy')
pdf.bullet_point('MOCK AI (default): Zero data leaves your machine')
pdf.bullet_point('OLLAMA (local): Runs on your laptop, zero cloud')
pdf.bullet_point('GEMINI (cloud): Only sends math results, not raw network data')
pdf.bullet_point('YOU control the AI provider via Settings')

pdf.benefit_box('TRUST: Your network topology never leaves your control unless YOU choose cloud AI.')

# ===== 8. DIFFERENTIATORS =====
pdf.add_page()
pdf.chapter_title('8. WHAT MAKES NETRIX AI DIFFERENT')

pdf.section_title('vs SIEM (Splunk, Elastic, QRadar)')
pdf.bullet_point('SIEM = Logs only. Reactive. "Something happened."')
pdf.bullet_point('Netrix = Topology + Math. Proactive. "Something CAN happen HERE."')
pdf.bullet_point('SIEM needs logs. Netrix works Day 1 with zero logs.')

pdf.section_title('vs BloodHound / Graph Tools')
pdf.bullet_point('BloodHound = Static AD only. No risk math. No AI. No simulation.')
pdf.bullet_point('Netrix = Any network. Full risk model. AI explanations. What-if simulation.')

pdf.section_title('vs CNAPP (Wiz, Orca, Palo Alto)')
pdf.bullet_point('CNAPP = Cloud only. Expensive ($100k+/year). Vendor lock-in.')
pdf.bullet_point('Netrix = On-prem + Cloud. Open source. Free. Runs anywhere.')

pdf.section_title('vs Manual Analysis (Visio, Excel, Whiteboard)')
pdf.bullet_point('Manual = Human error. Doesn\'t scale. No math. Static.')
pdf.bullet_point('Netrix = Automated math. Scales to 10k+ nodes. Dynamic. Recalculates instantly.')

pdf.section_title('Unique Combo (The "Secret Sauce")')
pdf.bullet_point('Graph Theory + Mathematics + AI + Interactive Viz + Simulation')
pdf.bullet_point('All in ONE tool. No other tool has ALL five.')

pdf.simple_note('Dusre tools dikhate hain "kya hua". Netrix dikhata hai "kya HO SAKTA hai aur kaise ROKEIN".')

# ===== 9. WHO CAN USE =====
pdf.add_page()
pdf.chapter_title('9. WHO CAN USE THIS')

pdf.section_title('No Coding Required to USE')
pdf.bullet_point('Security analysts - Point, click, analyze')
pdf.bullet_point('IT managers - Dashboards, reports, decisions')
pdf.bullet_point('CISOs - Executive view, risk posture')
pdf.bullet_point('Students - Learn by exploring')

pdf.section_title('Coding Required to EXTEND')
pdf.bullet_point('Python/FastAPI for backend changes')
pdf.bullet_point('React/TypeScript for frontend changes')
pdf.bullet_point('Graph algorithms (NetworkX) for new math')
pdf.bullet_point('Docker/Kubernetes for deployment')

pdf.section_title('Deployment Options')
pdf.bullet_point('LOCAL (laptop): Docker Compose up - 2 minutes')
pdf.bullet_point('SERVER: Docker + PostgreSQL + Nginx')
pdf.bullet_point('CLOUD: Any VPS, AWS, GCP, Azure')
pdf.bullet_point('KUBERNETES: Helm charts ready (community)')

pdf.section_title('Cost')
pdf.bullet_point('SOFTWARE: FREE (MIT License)')
pdf.bullet_point('INFRASTRUCTURE: Your hardware / cloud bill only')
pdf.bullet_point('AI: FREE (Mock/Ollama) or Pay-as-you-go (Gemini)')
pdf.bullet_point('NO per-user, per-node, per-GB licensing fees')

pdf.benefit_box('A 50-person company can run this for $20/month cloud cost. Enterprise tools: $50,000+/year.')

# ===== 10. FAQ =====
pdf.add_page()
pdf.chapter_title('10. QUESTIONS YOU MIGHT HAVE')

faqs = [
    ("Is this a real hacking tool?",
     "NO. It is a DEFENSIVE analysis and simulation platform. It only works on data you provide. It cannot scan, exploit, or attack anything. Think of it as a 'flight simulator' for network defense - you practice on a map, not real planes."),
    
    ("Do I need to be a mathematician to understand the results?",
     "NO. The AI explains everything in plain English. You see: 'This node is HIGH risk because it has 15 connections and sits on 40% of all paths.' You don't need to know the formula."),
    
    ("Can it handle my real network with 5,000 devices?",
     "The current demo handles ~500 nodes on a laptop. For 5,000+, you need a database (PostgreSQL) and more memory. The architecture supports it - the math (NetworkX) scales to ~10k on single machine. For 100k+, you'd use a graph database like Neo4j."),
    
    ("What if the AI makes a mistake?",
     "The AI NEVER makes decisions. It only EXPLAINS math results. The math is deterministic - same input = same output every time. You can verify every number yourself in the UI."),
    
    ("Is my network data sent to Google/OpenAI?",
     "Only if YOU choose Gemini provider in Settings. Default is MOCK AI (zero data leaves). Or use OLLAMA (runs locally on your machine). You are in control."),
    
    ("Can I import my real network data?",
     "Yes - CSV/JSON import is on the roadmap. Currently you can create networks via API. For hackathon demo, we use synthetic data with intentional weaknesses."),
    
    ("Is this production-ready?",
     "Core math engine: YES - tested, deterministic, verified. UI: YES - working, responsive. Auth/RBAC: YES - JWT, bcrypt, roles. Deployment: Docker ready. Missing: rate limiting, audit logs, some enterprise features."),
    
    ("How is this different from a vulnerability scanner?",
     "Scanner: 'This server has CVE-2024-1234 (CVSS 7.5)'. Netrix: 'This server has CVE-2024-1234 AND connects to 12 systems AND sits on path to database AND has admin access = CRITICAL PRIORITY'. Context matters."),
    
    ("Can I contribute or customize?",
     "YES! MIT License - free for commercial use. GitHub: github.com/code-with-rajatkapoor/netrix-ai. Add new algorithms, new AI providers, new visualizations, new simulators."),
    
    ("What is the learning curve?",
     "USE: 15 minutes to understand dashboard. EXTEND: 1-2 days if you know Python/React. GRAPH THEORY: Learn as you go - the UI visualizes what the math means."),
]

for i, (q, a) in enumerate(faqs, 1):
    pdf.set_font('Helvetica', 'B', 11)
    pdf.set_text_color(14, 165, 233)
    pdf.cell(0, 7, f'Q{i}: {q}', new_x="LMARGIN", new_y="NEXT")
    pdf.set_font('Helvetica', '', 11)
    pdf.set_text_color(0, 0, 0)
    pdf.multi_cell(0, 6, f'A: {a}')
    pdf.ln(4)

# ===== CLOSING =====
pdf.add_page()
pdf.ln(25)
pdf.set_font('Helvetica', 'B', 24)
pdf.set_text_color(14, 23, 42)
pdf.cell(0, 15, 'Netrix AI', align='C', new_x="LMARGIN", new_y="NEXT")
pdf.set_font('Helvetica', '', 16)
pdf.set_text_color(14, 165, 233)
pdf.cell(0, 12, 'Connecting Networks. Predicting Risks.', align='C', new_x="LMARGIN", new_y="NEXT")
pdf.ln(15)

pdf.set_font('Helvetica', '', 12)
pdf.set_text_color(100, 116, 139)
pdf.multi_cell(0, 7, 'This document explained Netrix AI in simple words for anyone to understand.', align='C')
pdf.ln(5)
pdf.multi_cell(0, 7, 'No PhD required. No coding required to use it. Just curiosity about security.', align='C')
pdf.ln(10)

pdf.set_font('Helvetica', 'B', 12)
pdf.set_text_color(14, 23, 42)
pdf.cell(0, 8, 'TL;DR (Too Long; Didn\'t Read)', align='C', new_x="LMARGIN", new_y="NEXT")
pdf.ln(3)
pdf.set_font('Helvetica', '', 11)
pdf.set_text_color(0, 0, 0)

tldr_points = [
    'Map your network as dots + lines (graph)',
    'Math calculates: importance, risk, attack paths',
    'Simulate defenses: "What if I lock this door?"',
    'AI explains in plain English with sources',
    'Visual dashboard, charts, interactive graph',
    'Free, open source, runs locally or cloud',
    'Defensive only - no hacking, no data theft',
]

for pt in tldr_points:
    pdf.bullet_point(pt)

pdf.ln(10)
pdf.set_font('Helvetica', 'I', 10)
pdf.set_text_color(148, 163, 184)
pdf.cell(0, 8, 'GitHub: github.com/code-with-rajatkapoor/netrix-ai', align='C', new_x="LMARGIN", new_y="NEXT")
pdf.cell(0, 8, 'License: MIT | Built for Hackathon 2024', align='C', new_x="LMARGIN", new_y="NEXT")

# Save
output_path = '/home/rajat/hackathon-workspace/netrix-ai/Netrix_AI_Simple_Explanation.pdf'
pdf.output(output_path)
print(f'PDF saved to: {output_path}')
print(f'Pages: {pdf.page_no()}')