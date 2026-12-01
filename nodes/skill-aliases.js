// Canonical skill names. In n8n, paste this file above the code that uses it.

const CANONICAL = {
  'JavaScript': ['js', 'ecmascript', 'es6'],
  'TypeScript': ['ts'],
  'Python': ['python3'],
  'Java': [],
  'C++': ['cpp'],
  'C#': ['csharp', 'c sharp'],
  'Go': ['golang'],
  'SQL': [],
  'HTML': ['html5'],
  'CSS': ['css3'],
  'Node.js': ['node', 'nodejs', 'node js'],
  'React': ['react.js', 'reactjs'],
  'Vue.js': ['vue', 'vuejs'],
  'Angular': ['angularjs', 'angular.js'],
  'Next.js': ['nextjs'],
  'Express': ['express.js', 'expressjs'],
  'Spring Boot': ['springboot'],
  '.NET': ['dotnet', 'dot net'],
  'REST APIs': ['rest', 'rest api', 'restful', 'restful api', 'restful apis'],
  'PostgreSQL': ['postgres', 'postgre sql'],
  'MySQL': [],
  'MongoDB': ['mongo'],
  'Redis': [],
  'pandas': [],
  'NumPy': [],
  'scikit-learn': ['sklearn', 'scikit learn'],
  'PyTorch': [],
  'TensorFlow': [],
  'Apache Spark': ['spark', 'pyspark'],
  'Apache Kafka': ['kafka'],
  'Machine Learning': ['ml'],
  'Deep Learning': [],
  'NLP': ['natural language processing'],
  'LLMs': ['llm', 'large language models'],
  'Power BI': ['powerbi'],
  'Tableau': [],
  'Excel': ['ms excel', 'microsoft excel'],
  'Git': [],
  'Docker': [],
  'Kubernetes': ['k8s'],
  'CI/CD': ['cicd', 'ci cd', 'continuous integration'],
  'GitHub Actions': ['github action'],
  'Tailwind CSS': ['tailwind', 'tailwindcss'],
  'Gradle': [],
  'Zustand': [],
  'Linux': [],
  'AWS': ['amazon web services'],
  'GCP': ['google cloud', 'google cloud platform'],
  'Azure': ['microsoft azure'],
};

const LOOKUP = new Map(
  Object.entries(CANONICAL).flatMap(([name, aliases]) =>
    [name, ...aliases].map((alias) => [alias.toLowerCase(), name]))
);

// Unknown names come back trimmed, with their original casing.
function canonicalSkill(name) {
  const clean = String(name ?? '').trim().replace(/\s+/g, ' ');
  return LOOKUP.get(clean.toLowerCase()) ?? clean;
}

// Every spelling of a skill, canonical name first.
function skillTerms(name) {
  const canonical = canonicalSkill(name);
  return [canonical, ...(CANONICAL[canonical] ?? [])];
}

if (typeof module !== 'undefined') module.exports = { canonicalSkill, skillTerms };
