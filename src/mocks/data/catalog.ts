/**
 * Static vocabulary for the seed generator. Kept as plain data so generated
 * incidents read like a real on-call queue rather than lorem ipsum.
 */
import type { UserSummary } from '@/api/schemas';

/** The simulated signed-in user (authentication is out of scope). */
export const CURRENT_USER: UserSummary = {
  id: 'usr-current',
  name: 'Current User',
  email: 'current.user@example.com',
};

/** Actor for alert-created incidents; not assignable. */
export const ALERTING_USER: UserSummary = {
  id: 'usr-system',
  name: 'AtlasOps Alerting',
  email: 'alerts@example.com',
};

// Index + 1 becomes the id, which keeps the contract's examples
// (usr-4 Daniel Brooks, usr-12 Maya Chen, usr-18 Omar Hassan) intact.
const TEAM: readonly (readonly [name: string, email: string])[] = [
  ['Priya Natarajan', 'priya@example.com'],
  ['Lukas Becker', 'lukas@example.com'],
  ['Amara Okafor', 'amara@example.com'],
  ['Daniel Brooks', 'daniel@example.com'],
  ['Sofia Alvarez', 'sofia@example.com'],
  ['Kenji Watanabe', 'kenji@example.com'],
  ['Hannah Schmidt', 'hannah@example.com'],
  ['Mateo Rossi', 'mateo@example.com'],
  ['Aisha Rahman', 'aisha@example.com'],
  ['Jonas Lindqvist', 'jonas@example.com'],
  ['Grace Kim', 'grace@example.com'],
  ['Maya Chen', 'maya@example.com'],
  ['Tomás Ferreira', 'tomas@example.com'],
  ['Leila Haddad', 'leila@example.com'],
  ['Ethan Walker', 'ethan@example.com'],
  ['Zanele Dlamini', 'zanele@example.com'],
  ['Arjun Mehta', 'arjun@example.com'],
  ['Omar Hassan', 'omar@example.com'],
  ['Chloe Martin', 'chloe@example.com'],
  ['Viktor Novak', 'viktor@example.com'],
  ['Nadia Petrova', 'nadia@example.com'],
  ['Samuel Owusu', 'samuel@example.com'],
  ['Isabela Costa', 'isabela@example.com'],
  ["Ryan O'Connor", 'ryan@example.com'],
];

export const TEAM_USERS: readonly UserSummary[] = TEAM.map(([name, email], index) => ({
  id: `usr-${index + 1}`,
  name,
  email,
}));

type ServiceKind = 'api' | 'web' | 'worker' | 'edge' | 'pipeline';

export const SERVICES: readonly (readonly [name: string, kind: ServiceKind])[] = [
  ['payments-api', 'api'],
  ['checkout-web', 'web'],
  ['identity-service', 'api'],
  ['notification-worker', 'worker'],
  ['reporting-api', 'api'],
  ['search-api', 'api'],
  ['inventory-service', 'api'],
  ['orders-api', 'api'],
  ['auth-gateway', 'edge'],
  ['billing-worker', 'worker'],
  ['cdn-edge', 'edge'],
  ['data-pipeline', 'pipeline'],
];

export const REGIONS = [
  'us-east-1',
  'us-west-2',
  'eu-west-1',
  'eu-central-1',
  'ap-southeast-1',
  'ap-northeast-1',
] as const;

export const DEPENDENCIES = [
  'postgres-primary',
  'redis-cache',
  'kafka',
  'the payment provider',
  'object storage',
  'elasticsearch',
] as const;

/** Placeholders: {svc} {region} {dep} {n} {version} */
const COMMON_TITLES = [
  'Elevated 5xx error rate on {svc}',
  'p95 latency above SLO for {svc}',
  '{svc} health checks failing in {region}',
  'Memory usage climbing steadily on {svc}',
  'Deploy {version} of {svc} failing readiness probes',
  'TLS certificate for {svc} expires in {n} days',
] as const;

export const TITLE_TEMPLATES: Record<ServiceKind, readonly string[]> = {
  api: [
    ...COMMON_TITLES,
    'Connection pool exhaustion in {svc}',
    'Increased timeouts from {svc} to {dep}',
    'Rate limiter rejecting legitimate traffic on {svc}',
    'Elevated database lock waits for {svc}',
  ],
  web: [
    ...COMMON_TITLES,
    'Client-side error rate spiking on {svc}',
    'Core Web Vitals regression on {svc}',
    'Static assets returning 404 on {svc}',
  ],
  worker: [
    ...COMMON_TITLES,
    '{svc} queue backlog above {n}k messages',
    'Dead-letter queue growing for {svc}',
    '{svc} consumers crash-looping after deploy',
    'Duplicate message processing detected in {svc}',
  ],
  edge: [
    ...COMMON_TITLES,
    'Cache hit ratio dropped sharply on {svc}',
    'Origin errors from {svc} in {region}',
    'Elevated TLS handshake failures on {svc}',
  ],
  pipeline: [
    ...COMMON_TITLES,
    '{svc} nightly job missed its deadline',
    'Data freshness lag exceeds {n} minutes in {svc}',
    'Schema mismatch rejecting events in {svc}',
  ],
};

export const DESCRIPTION_IMPACT = [
  'Customers in {region} are seeing intermittent failures.',
  'Roughly {n}% of requests are affected.',
  'Error budget burn rate is {n}x the sustainable level.',
  'Internal dashboards are degraded; no confirmed customer impact yet.',
  'Support has received {n} related tickets in the last hour.',
] as const;

export const DESCRIPTION_DETECTION = [
  'Detected by synthetic monitoring.',
  'Triggered by the SLO burn-rate alert.',
  'Reported by the support team.',
  'Flagged by the anomaly detector after {n} minutes above threshold.',
] as const;

export const DESCRIPTION_CONTEXT = [
  'No deploys in the last two hours.',
  'Started shortly after deploy {version}.',
  'Upstream dependency {dep} shows elevated latency.',
  'Traffic is {n}% above the weekly baseline.',
  'A configuration change was rolled out to {region} earlier today.',
] as const;

export const NOTE_MESSAGES = [
  'Acknowledged, looking into it now.',
  'Error rate correlates with deploy {version}; preparing a rollback.',
  'Rolled back to the previous version, monitoring recovery.',
  'Scaled {svc} out by {n} replicas as a mitigation.',
  'Dashboards show recovery to baseline over the last 15 minutes.',
  'Engaged the {dep} on-call; they confirm elevated latency on their side.',
  'Customer support notified and the status page is updated.',
  'Root cause identified: a misconfigured feature flag in {region}.',
  'Restarted the affected worker pool and error rates are recovering.',
  'Opened a follow-up ticket for the post-incident review.',
  'Unable to reproduce in staging; collecting more logs.',
  'Temporarily increased log verbosity on {region} nodes.',
  'Failover to the secondary region completed without data loss.',
  'Retry storm from clients is amplifying load; enabling backoff.',
  'Confirmed the fix in production; keeping this open for an hour to watch.',
] as const;

/** Seeded rarely on purpose: proves user content renders as text, never as HTML. */
export const MARKUP_NOTE_MESSAGE =
  'Partner webhook payload contained <img src=x onerror=alert(1)>. The WAF rule is matching it.';
