import { hash } from 'argon2';
import { PrismaClient, type Prisma } from '../src/generated/prisma/client.js';
import { createAdapter } from '../src/prisma/adapter.js';

/**
 * Demo data. Safe to run again: it rebuilds the demo workspace and touches nothing else.
 * The passwords are public, so never seed a real deployment.
 */
const PASSWORD = 'Demo1234!';
const WORKSPACE_ID = '01900000-0000-7000-8000-000000000001';
const DAY = 24 * 60 * 60 * 1000;

const USERS = [
  { email: 'owner@example.com', name: 'Olena Koval', role: 'OWNER' },
  { email: 'member@example.com', name: 'Marko Bondar', role: 'MEMBER' },
  { email: 'member2@example.com', name: 'Iryna Shevchuk', role: 'MEMBER' },
  { email: 'viewer@example.com', name: 'Viktor Lys', role: 'VIEWER' },
] as const;

const PROJECTS = [
  {
    name: 'Website Redesign',
    description: 'New marketing site and pricing page',
    tasks: [
      'Audit current page speed',
      'Collect brand assets',
      'Design new homepage hero',
      'Rewrite pricing page copy',
      'Build responsive navigation',
      'Set up image optimisation',
      'Add cookie consent banner',
      'Migrate blog posts to the new CMS',
      'Fix layout shift on mobile',
      'Add structured data for SEO',
      'Run accessibility audit',
      'Implement contact form',
      'Set up 301 redirects',
      'Record product tour video',
      'A/B test the sign-up button',
      'Translate landing page to German',
    ],
  },
  {
    name: 'Mobile App',
    description: 'iOS and Android client, first public release',
    tasks: [
      'Choose navigation library',
      'Implement login screen',
      'Set up crash reporting',
      'Add offline cache for tasks',
      'Design empty states',
      'Support dark mode',
      'Fix keyboard covering inputs',
      'Add pull-to-refresh',
      'Configure push notifications',
      'Reduce cold start time',
      'Handle expired sessions',
      'Prepare store screenshots',
      'Write privacy policy',
      'Beta test with 20 customers',
      'Add biometric unlock',
      'Submit to app stores',
    ],
  },
  {
    name: 'Billing Platform',
    description: 'Subscriptions, invoices and usage reports',
    tasks: [
      'Model subscription plans',
      'Integrate payment provider sandbox',
      'Generate PDF invoices',
      'Handle failed payments',
      'Add VAT calculation',
      'Build plan upgrade flow',
      'Verify webhook signatures',
      'Make webhooks idempotent',
      'Export invoices to CSV',
      'Alert on payment error spikes',
      'Add proration for mid-cycle changes',
      'Reconcile payouts daily',
      'Show usage on the account page',
      'Support annual billing',
      'Document refund process',
      'Load test invoice generation',
    ],
  },
];

/** Days since completion for each finished task: an uneven but believable eight weeks. */
const COMPLETED_DAYS_AGO = [
  1, 1, 2, 3, 5, 6, 8, 9, 9, 12, 15, 16, 17, 18, 19, 20, 23, 26, 29, 30, 31, 33, 37, 40, 43, 44, 45,
  47, 51, 53,
];
const PRIORITIES = ['MEDIUM', 'HIGH', 'LOW', 'MEDIUM', 'URGENT', 'MEDIUM', 'HIGH', 'LOW'] as const;
const OPEN_STATUSES = ['TODO', 'IN_PROGRESS', 'TODO', 'IN_REVIEW', 'TODO', 'IN_PROGRESS'] as const;

async function seed(prisma: PrismaClient): Promise<void> {
  const passwordHash = await hash(PASSWORD); // argon2id by default; slow, so outside the transaction
  const now = Date.now();
  const daysFromNow = (days: number) => new Date(now + days * DAY);

  await prisma.$transaction(async (tx) => {
    const users: { id: string; role: (typeof USERS)[number]['role'] }[] = [];
    for (const { email, name, role } of USERS) {
      const { id } = await tx.user.upsert({
        where: { email },
        create: { email, name, passwordHash },
        update: { name, passwordHash },
      });
      users.push({ id, role });
    }
    const editors = users.filter((user) => user.role !== 'VIEWER').map((user) => user.id);

    await tx.workspace.deleteMany({ where: { id: WORKSPACE_ID } });
    await tx.workspace.create({
      data: {
        id: WORKSPACE_ID,
        name: 'Acme Demo',
        memberships: { create: users.map(({ id, role }) => ({ userId: id, role })) },
      },
    });

    const tasks: Prisma.TaskCreateManyInput[] = [];
    for (const [p, { name, description, tasks: titles }] of PROJECTS.entries()) {
      const project = await tx.project.create({
        data: { workspaceId: WORKSPACE_ID, name, description },
      });

      for (const [t, title] of titles.entries()) {
        const n = t * PROJECTS.length + p; // interleaves the projects over time
        const doneDaysAgo = COMPLETED_DAYS_AGO[n];
        const done = doneDaysAgo !== undefined;
        const createdDaysAgo = done ? doneDaysAgo + 3 + (n % 9) : 1 + (n % 14);

        tasks.push({
          workspaceId: WORKSPACE_ID,
          projectId: project.id,
          createdById: editors[n % editors.length]!,
          assigneeId: !done && n % 5 === 0 ? null : editors[(n + 1) % editors.length]!,
          title,
          status: done ? 'DONE' : OPEN_STATUSES[n % OPEN_STATUSES.length]!,
          priority: PRIORITIES[n % PRIORITIES.length]!,
          createdAt: daysFromNow(-createdDaysAgo),
          completedAt: done ? daysFromNow(-doneDaysAgo) : null,
          // Some open tasks are overdue, some have no date.
          dueDate: n % 4 === 3 ? null : daysFromNow(done ? 1 - doneDaysAgo : (n % 16) - 3),
        });
      }
    }
    await tx.task.createMany({ data: tasks });
    console.log(
      `Seeded ${users.length} users, ${PROJECTS.length} projects, ${tasks.length} tasks.`,
    );
  });

  console.log(`Sign in as ${USERS.map((user) => user.email).join(', ')} / ${PASSWORD}`);
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is not set');

const prisma = new PrismaClient({ adapter: createAdapter(connectionString) });
try {
  await seed(prisma);
} finally {
  await prisma.$disconnect();
}
