import { PrismaClient, ConfigStatus, OrganizationRole, PlanType, OrganizationStatus, QuoteStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { buildPergolaTemplateConfig } from '../src/modules/configs/configs.service';

const prisma = new PrismaClient();

async function main() {
  const email = 'demo@triad.dev';
  const passwordHash = await argon2.hash('Password123!');

  let org = await prisma.organization.findFirst({
    where: { name: 'Triad Demo Studio' },
  });

  if (!org) {
    org = await prisma.organization.create({
      data: {
        name: 'Triad Demo Studio',
        plan: PlanType.PRO,
        status: OrganizationStatus.ACTIVE,
      },
    });
  }

  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        firstName: 'Demo',
        lastName: 'Founder',
        passwordHash,
        emailVerified: new Date(),
      },
    });
  }

  await prisma.organizationMembership.upsert({
    where: {
      userId_organizationId: {
        userId: user.id,
        organizationId: org.id,
      },
    },
    update: { role: OrganizationRole.OWNER },
    create: {
      userId: user.id,
      organizationId: org.id,
      role: OrganizationRole.OWNER,
    },
  });

  const existingConfig = await prisma.config.findFirst({
    where: { organizationId: org.id, name: 'Bioclimatic Pergola' },
  });

  const templateJson = buildPergolaTemplateConfig('Bioclimatic Pergola') as any;

  const config = existingConfig
    ? await prisma.config.update({
        where: { id: existingConfig.id },
        data: {
          status: ConfigStatus.PUBLISHED,
          jsonConfig: templateJson,
        },
      })
    : await prisma.config.create({
        data: {
          name: 'Bioclimatic Pergola',
          slug: 'bioclimatic-pergola',
          version: 1,
          status: ConfigStatus.PUBLISHED,
          publishedAt: new Date(),
          jsonConfig: templateJson,
          organizationId: org.id,
        },
      });

  const existingLead = await prisma.lead.findFirst({
    where: { organizationId: org.id },
  });

  if (!existingLead) {
    const lead = await prisma.lead.create({
      data: {
        organizationId: org.id,
        customerInfo: {
          name: 'Alex Morgan',
          email: 'alex.morgan@example.com',
          phone: '+1 555-0142',
          company: 'Outdoor Living Co.',
        },
        configSnapshot: config.jsonConfig as any,
        fieldsSnapshot: {
          width: 4.5,
          depth: 3.5,
          height: 2.8,
          roofType: 'bioclimatic_louvers',
          showRoof: true,
          frameColor: '#334155',
        },
      },
    });

    await prisma.quote.create({
      data: {
        organizationId: org.id,
        leadId: lead.id,
        configId: config.id,
        totalPriceCents: 895000,
        currency: 'EUR',
        lineItems: [
          { label: 'Base Price', amount_cents: 450000 },
          { label: 'Per Meter: width', amount_cents: 202500 },
          { label: 'Per Meter: depth', amount_cents: 122500 },
          { label: 'Option: roofType = bioclimatic_louvers', amount_cents: 120000 },
        ],
        status: QuoteStatus.SENT,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
  }

  console.log('Seed completed:', {
    email,
    password: 'Password123!',
    organizationId: org.id,
    configId: config.id,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
