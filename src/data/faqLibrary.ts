import type { FaqQuestion } from '../types';

export const FAQ_CATEGORIES = [
  'All',
  'Tell me about yourself',
  'Strengths and weaknesses',
  'Why should we hire you?',
  'Why do you want to join this company?',
  'Explain your projects',
  'Describe a challenging situation',
  'Leadership and teamwork',
  'Career goals',
  'Salary expectations',
  'Situational and behavioral questions',
] as const;

export const FAQ_LIBRARY: FaqQuestion[] = [
  {
    id: 'faq_intro_1',
    category: 'Tell me about yourself',
    question: 'Tell me about yourself and what brings you to this role.',
    purpose:
      'Sets the conversational anchor for the interview and evaluates how concisely you connect your background to the target role.',
    interviewerExpects:
      'A structured 60–90 second narrative covering current role/focus, key measurable achievements, and why this opportunity is the logical next step—not a chronological recitation of your entire resume.',
    recommendedStructure: [
      'Present: Your current role, core expertise, and primary focus area.',
      'Past: 1–2 relevant achievements or projects with concrete outcomes.',
      'Future: Why this specific role and team align with what you want to build next.',
    ],
    exampleAnswer:
      'I am currently a full-stack engineer focused on building low-latency web applications with TypeScript and React. Over the past two years, I led the redesign of our customer onboarding workflow, reducing drop-off by 24% through faster validation and clearer UX. Before that, I completed an internship scaling analytics pipelines. I am excited about this role because your team is tackling real-time user workflows where performance and product polish directly drive retention.',
  },
  {
    id: 'faq_strength_1',
    category: 'Strengths and weaknesses',
    question: 'What is your greatest strength, and what is an area you are actively improving?',
    purpose:
      'Assesses self-awareness, professional honesty, and whether you take concrete ownership of skill gaps.',
    interviewerExpects:
      'A role-relevant strength backed by a brief example, paired with a real, non-cliché growth area and the deliberate system you use to improve it.',
    recommendedStructure: [
      'Strength: Name one clear capability and give a brief proof point.',
      'Growth Area: State a genuine skill you are developing (avoid disguised strengths like "I work too hard").',
      'Action: Explain the concrete habit or process you use today to manage and improve it.',
    ],
    exampleAnswer:
      'My strongest skill is breaking ambiguous technical problems into clear milestones so cross-functional teammates stay aligned. For instance, during a recent API migration, I drafted a shared contract doc that prevented two weeks of rework. On the growth side, I used to spend too much time perfecting internal edge cases before sharing early prototypes. Over the last six months, I adopted a strict 48-hour demo checkpoint rule with peers so I get directional feedback much earlier.',
  },
  {
    id: 'faq_hire_1',
    category: 'Why should we hire you?',
    question: 'Why should we hire you for this role over other qualified candidates?',
    purpose:
      'Tests your ability to synthesize the role requirements and articulate your distinctive value proposition concisely.',
    interviewerExpects:
      'Direct alignment between the team’s problems and your proven capabilities—delivered with composed certainty rather than vague superlatives.',
    recommendedStructure: [
      'Core Match: Highlight 2–3 essential capabilities the role demands.',
      'Evidence: Tie each capability to a specific delivered result.',
      'Team Impact: Describe how you accelerate execution or elevate team quality from month one.',
    ],
    exampleAnswer:
      'You should hire me because I combine strong engineering fundamentals with product ownership. In my last project, I owned both backend reliability and frontend usability, cutting query latency by 35% while collaborating directly with designers. Beyond shipping code quickly, I document decisions clearly so new teammates ramp faster. That mix lets me contribute immediately on day one.',
  },
  {
    id: 'faq_company_1',
    category: 'Why do you want to join this company?',
    question: 'Why do you want to join this company right now?',
    purpose:
      'Measures genuine preparation, motivation, and whether you understand the company’s product, customers, and engineering or business challenges.',
    interviewerExpects:
      'Specific references to the company’s product, mission, or market position—not generic praise that could apply to any employer.',
    recommendedStructure: [
      'Company Signal: Reference a specific product, engineering blog, or customer problem they solve.',
      'Personal Resonance: Explain why that domain matters to you professionally.',
      'Contribution: Connect your skills to where the company is heading next.',
    ],
    exampleAnswer:
      'What stands out to me about your company is how you simplify complex compliance workflows for mid-market teams without forcing heavy configuration. Having built internal tooling myself, I know how hard it is to make technical systems feel effortless. I want to bring my experience in workflow automation and clean UI architecture to help scale your next-generation self-serve platform.',
  },
  {
    id: 'faq_project_1',
    category: 'Explain your projects',
    question: 'Walk me through a project you are most proud of and the technical trade-offs you made.',
    purpose:
      'Evaluates technical depth, architectural reasoning, ownership, and clarity when explaining complex systems to others.',
    interviewerExpects:
      'Clear context, your personal contribution (using "I" rather than only "we"), a real trade-off you evaluated, and measurable outcomes.',
    recommendedStructure: [
      'Problem & Goal: What needed to be solved and why it mattered.',
      'Your Ownership: The specific architecture or modules you designed and built.',
      'Trade-Off: An alternative you rejected and why your choice fit the constraints.',
      'Outcome: Quantifiable impact or key lessons learned.',
    ],
    exampleAnswer:
      'I built a real-time inventory sync service for a multi-warehouse retail tool. My responsibility was designing the event ingestion pipeline. Rather than polling supplier APIs every minute—which caused rate-limit failures—I introduced a webhook queue with idempotent retries. That trade-off added initial queue setup complexity, but it eliminated duplicate stock updates and reduced sync lag from four minutes to under three seconds.',
  },
  {
    id: 'faq_challenge_1',
    category: 'Describe a challenging situation',
    question: 'Describe a challenging obstacle or unexpected failure you faced and how you resolved it.',
    purpose:
      'Evaluates composure under pressure, root-cause thinking, accountability, and resilience.',
    interviewerExpects:
      'A specific high-stakes situation handled calmly using the STAR framework, ending with a systemic fix that prevented recurrence.',
    recommendedStructure: [
      'Situation: Briefly set the context and stakes.',
      'Task: Clarify what you were responsible for resolving.',
      'Action: Detail the diagnostic and communication steps you took.',
      'Result: Share the outcome and what process changed afterward.',
    ],
    exampleAnswer:
      'Two days before a major release, a database migration stalled in staging due to an unexpected lock on a high-traffic table. I was responsible for getting the release back on track. First, I communicated a clear status update to product leads, then isolated the lock by splitting the backfill into small batched transactions during low-traffic windows. The release shipped on schedule with zero downtime, and we added automated migration lock checks to our CI pipeline afterward.',
  },
  {
    id: 'faq_team_1',
    category: 'Leadership and teamwork',
    question: 'Tell me about a time you disagreed with a teammate or led a group through conflicting opinions.',
    purpose:
      'Assesses emotional maturity, collaborative persuasion, and ability to reach consensus without ego.',
    interviewerExpects:
      'Respectful framing of the other person’s viewpoint, data-driven alignment, and focus on the shared user or business outcome.',
    recommendedStructure: [
      'Context: What decision was being debated and why.',
      'Perspective: Acknowledge the merit in your teammate’s position.',
      'Resolution: How you tested assumptions or aligned on criteria.',
      'Result: The shared outcome and relationship afterward.',
    ],
    exampleAnswer:
      'During a sprint planning cycle, a teammate wanted to adopt a new state library while I preferred keeping our existing lighter pattern to meet an upcoming launch deadline. I understood their concern about long-term maintainability, so I proposed building a quick one-hour benchmark comparing bundle size and boilerplate on our actual form flow. The data showed our existing setup covered 90% of needs cleanly, so we deferred the migration and shipped on time together.',
  },
  {
    id: 'faq_goals_1',
    category: 'Career goals',
    question: 'Where do you see your career progressing over the next two to three years?',
    purpose:
      'Checks whether your ambitions align with the growth path available in this role and organization.',
    interviewerExpects:
      'Skill-centered progression grounded in delivering impact first, rather than rigid title chasing.',
    recommendedStructure: [
      'Year 1 Mastery: Deepen domain expertise and deliver consistently in this role.',
      'Year 2–3 Scope: Expand into mentoring, architectural ownership, or cross-team initiatives.',
      'Role Alignment: Tie that trajectory directly back to opportunities at this company.',
    ],
    exampleAnswer:
      'Over the next year, my priority is mastering your product stack and becoming a reliable contributor on core customer-facing features. Within two to three years, I want to grow into owning end-to-end system design for major product areas and mentoring junior engineers. Because your engineering org is expanding its platform team, this role gives me room to grow through deeper technical impact.',
  },
  {
    id: 'faq_salary_1',
    category: 'Salary expectations',
    question: 'What are your compensation or salary expectations for this position?',
    purpose:
      'Aligns mutual expectations while evaluating professional poise during a sensitive negotiation moment.',
    interviewerExpects:
      'A well-researched, market-calibrated range (or polite deferral until role scope is fully clarified) stated calmly without defensiveness.',
    recommendedStructure: [
      'Anchor on Fit: Express enthusiasm for the role scope first.',
      'Market Range: Share a realistic, researched range based on level and location.',
      'Flexibility: Note openness to total compensation (base, equity, benefits).',
    ],
    exampleAnswer:
      'I am primarily focused on finding the right role where I can have strong impact. Based on my experience and market benchmarks for similar mid-level engineering roles in this region, I am targeting a base range between 120,000 and 135,000, while remaining flexible depending on total compensation, benefits, and growth scope.',
  },
  {
    id: 'faq_behavioral_1',
    category: 'Situational and behavioral questions',
    question: 'If you were given an urgent task with unclear requirements and a tight deadline, how would you proceed?',
    purpose:
      'Tests structured prioritization, proactive clarification, and decision-making under ambiguity.',
    interviewerExpects:
      'A logical step-by-step action plan: clarify success criteria quickly, identify assumptions, ship an iterative milestone, and communicate trade-offs.',
    recommendedStructure: [
      'Clarify Core Goal: Ask 2–3 targeted questions to define "done" and the hard constraint.',
      'De-Risk Early: Identify the highest-risk unknown and validate a minimal slice.',
      'Communicate Cadence: Set short check-ins so stakeholders see progress and can course-correct.',
    ],
    exampleAnswer:
      'First, I would spend 15 minutes with the stakeholder to clarify the single must-have outcome, the non-negotiable deadline, and who the end user is. Next, I would break the task into a core deliverable versus nice-to-haves, document my assumptions in writing, and share an early draft halfway through the timeline so any course correction happens before the deadline.',
  },
];
