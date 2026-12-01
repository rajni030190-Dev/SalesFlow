import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding SalesFlow CRM database with realistic demonstration data...');

  // Clear existing records
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.activity.deleteMany();
  await prisma.quotationItem.deleteMany();
  await prisma.quotation.deleteMany();
  await prisma.product.deleteMany();
  await prisma.deal.deleteMany();
  await prisma.dealStage.deleteMany();
  await prisma.contact.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.lead.deleteMany();
  await prisma.salesTarget.deleteMany();
  await prisma.user.deleteMany();
  await prisma.team.deleteMany();
  await prisma.organization.deleteMany();

  const defaultPasswordHash = await bcrypt.hash('SalesFlow2026!', 12);

  // 1. Create Primary Organization
  const apexOrg = await prisma.organization.create({
    data: {
      name: 'Apex Global Technologies',
      slug: 'apex-global',
      billingTier: 'ENTERPRISE',
      currency: 'USD',
      isActive: true,
    },
  });

  // Secondary Organization to prove multi-tenant isolation
  const horizonOrg = await prisma.organization.create({
    data: {
      name: 'Horizon Logistics Inc.',
      slug: 'horizon-logistics',
      billingTier: 'PROFESSIONAL',
      currency: 'USD',
      isActive: true,
    },
  });

  // 2. Create Users for Apex Global
  const superAdmin = await prisma.user.create({
    data: {
      organizationId: apexOrg.id,
      email: 'superadmin@salesflow.com',
      passwordHash: defaultPasswordHash,
      firstName: 'Arthur',
      lastName: 'Pendelton',
      role: 'SUPER_ADMIN',
      phone: '+1 (555) 010-0001',
    },
  });

  const companyAdmin = await prisma.user.create({
    data: {
      organizationId: apexOrg.id,
      email: 'admin@apexsolutions.com',
      passwordHash: defaultPasswordHash,
      firstName: 'Elena',
      lastName: 'Rostova',
      role: 'COMPANY_ADMIN',
      phone: '+1 (555) 010-0002',
    },
  });

  const salesManager = await prisma.user.create({
    data: {
      organizationId: apexOrg.id,
      email: 'manager@apexsolutions.com',
      passwordHash: defaultPasswordHash,
      firstName: 'Marcus',
      lastName: 'Vance',
      role: 'SALES_MANAGER',
      phone: '+1 (555) 010-0003',
    },
  });

  // 3. Create Teams
  const enterpriseTeam = await prisma.team.create({
    data: {
      organizationId: apexOrg.id,
      managerId: salesManager.id,
      name: 'Enterprise Strategic Sales',
      description: 'Handles Fortune 500 accounts and enterprise-tier deals',
    },
  });

  const alexRep = await prisma.user.create({
    data: {
      organizationId: apexOrg.id,
      teamId: enterpriseTeam.id,
      email: 'alex.reed@apexsolutions.com',
      passwordHash: defaultPasswordHash,
      firstName: 'Alex',
      lastName: 'Reed',
      role: 'SALES_EXECUTIVE',
      phone: '+1 (555) 010-0004',
    },
  });

  const sophiaRep = await prisma.user.create({
    data: {
      organizationId: apexOrg.id,
      teamId: enterpriseTeam.id,
      email: 'sophia.chen@apexsolutions.com',
      passwordHash: defaultPasswordHash,
      firstName: 'Sophia',
      lastName: 'Chen',
      role: 'SALES_EXECUTIVE',
      phone: '+1 (555) 010-0005',
    },
  });

  // User for Horizon Org (isolated)
  await prisma.user.create({
    data: {
      organizationId: horizonOrg.id,
      email: 'admin@horizonlogistics.com',
      passwordHash: defaultPasswordHash,
      firstName: 'Derek',
      lastName: 'Holt',
      role: 'COMPANY_ADMIN',
      phone: '+1 (555) 020-0001',
    },
  });

  // 4. Create Standard Deal Stages for Apex Org
  const stagesData = [
    { name: 'New', displayOrder: 1, defaultProbability: 10, isWon: false, isLost: false },
    { name: 'Contacted', displayOrder: 2, defaultProbability: 25, isWon: false, isLost: false },
    { name: 'Qualified', displayOrder: 3, defaultProbability: 50, isWon: false, isLost: false },
    { name: 'Proposal', displayOrder: 4, defaultProbability: 70, isWon: false, isLost: false },
    { name: 'Negotiation', displayOrder: 5, defaultProbability: 85, isWon: false, isLost: false },
    { name: 'Won', displayOrder: 6, defaultProbability: 100, isWon: true, isLost: false },
    { name: 'Lost', displayOrder: 7, defaultProbability: 0, isWon: false, isLost: true },
  ];

  const stages: Record<string, any> = {};
  for (const s of stagesData) {
    const stage = await prisma.dealStage.create({
      data: {
        organizationId: apexOrg.id,
        ...s,
      },
    });
    stages[s.name] = stage;
  }

  // 5. Create Catalog Products
  const products = [
    await prisma.product.create({
      data: {
        organizationId: apexOrg.id,
        sku: 'APX-PLAT-01',
        name: 'Apex Core SaaS Platform License (Annual)',
        description: 'Full multi-seat cloud software license with high-availability clustering',
        unitPrice: 14500,
        taxRate: 8.5,
      },
    }),
    await prisma.product.create({
      data: {
        organizationId: apexOrg.id,
        sku: 'APX-ONB-02',
        name: 'Enterprise Guided Implementation & Migration',
        description: 'Dedicated solution architect onboarding and historical data transfer',
        unitPrice: 5000,
        taxRate: 8.5,
      },
    }),
    await prisma.product.create({
      data: {
        organizationId: apexOrg.id,
        sku: 'APX-SUP-03',
        name: '24/7 Dedicated Technical Support SLA',
        description: '15-minute response time guarantee with dedicated account engineer',
        unitPrice: 3200,
        taxRate: 8.5,
      },
    }),
    await prisma.product.create({
      data: {
        organizationId: apexOrg.id,
        sku: 'APX-API-04',
        name: 'Custom Webhook & REST API Integration Suite',
        description: 'Pre-configured ERP connectors and high-throughput API endpoints',
        unitPrice: 6500,
        taxRate: 8.5,
      },
    }),
  ];

  // 6. Create Customers
  const customerAcme = await prisma.customer.create({
    data: {
      organizationId: apexOrg.id,
      ownerUserId: alexRep.id,
      companyName: 'Acme Corporation International',
      industry: 'Manufacturing & Supply',
      website: 'https://acme-corp.example.com',
      taxId: 'US-987456123',
      addressLine: '450 Industrial Parkway, Suite 800',
      city: 'Chicago',
      state: 'IL',
      country: 'United States',
      postalCode: '60601',
      contacts: {
        create: [
          {
            firstName: 'Sarah',
            lastName: 'Jenkins',
            email: 'sjenkins@acme-corp.example.com',
            phone: '+1 (312) 555-0144',
            designation: 'VP of Procurement',
            isPrimary: true,
          },
          {
            firstName: 'David',
            lastName: 'Miller',
            email: 'dmiller@acme-corp.example.com',
            phone: '+1 (312) 555-0145',
            designation: 'Head of IT Operations',
            isPrimary: false,
          },
        ],
      },
    },
  });

  const customerNovus = await prisma.customer.create({
    data: {
      organizationId: apexOrg.id,
      ownerUserId: sophiaRep.id,
      companyName: 'Novus Financial Holdings',
      industry: 'Banking & FinTech',
      website: 'https://novusfinancial.example.com',
      taxId: 'US-876543210',
      addressLine: '120 Wall Street, 24th Floor',
      city: 'New York',
      state: 'NY',
      country: 'United States',
      postalCode: '10005',
      contacts: {
        create: [
          {
            firstName: 'Michael',
            lastName: 'Sterling',
            email: 'm.sterling@novusfinancial.example.com',
            phone: '+1 (212) 555-0199',
            designation: 'Chief Technology Officer',
            isPrimary: true,
          },
        ],
      },
    },
  });

  const customerVanguard = await prisma.customer.create({
    data: {
      organizationId: apexOrg.id,
      ownerUserId: alexRep.id,
      companyName: 'Vanguard Medical Systems',
      industry: 'Healthcare Technology',
      website: 'https://vanguardmed.example.com',
      taxId: 'US-345678912',
      addressLine: '800 Innovation Way',
      city: 'Boston',
      state: 'MA',
      country: 'United States',
      postalCode: '02110',
      contacts: {
        create: [
          {
            firstName: 'Dr. Evelyn',
            lastName: 'Holloway',
            email: 'eholloway@vanguardmed.example.com',
            phone: '+1 (617) 555-0122',
            designation: 'Chief Medical Information Officer',
            isPrimary: true,
          },
        ],
      },
    },
  });

  // 7. Create Deals across Pipeline Stages
  const dealsData = [
    {
      customerId: customerAcme.id,
      stageId: stages['Won'].id,
      ownerUserId: alexRep.id,
      title: 'Acme Global ERP & SaaS Digital Overhaul',
      value: 48500,
      probability: 100,
      expectedCloseDate: new Date('2026-11-15'),
      closedAt: new Date('2026-11-15'),
      winLossReason: 'Superior enterprise multi-tenant architecture and SLA guarantee',
    },
    {
      customerId: customerNovus.id,
      stageId: stages['Won'].id,
      ownerUserId: sophiaRep.id,
      title: 'Novus Secure Cloud Migration Project',
      value: 62000,
      probability: 100,
      expectedCloseDate: new Date('2026-10-28'),
      closedAt: new Date('2026-10-28'),
      winLossReason: 'Met all compliance standards with customized RBAC',
    },
    {
      customerId: customerVanguard.id,
      stageId: stages['Negotiation'].id,
      ownerUserId: alexRep.id,
      title: 'Vanguard Health Platform Expansion',
      value: 38000,
      probability: 85,
      expectedCloseDate: new Date('2026-12-20'),
      notes: 'Final contract review in legal. Discussing multi-year payment schedule.',
    },
    {
      customerId: customerAcme.id,
      stageId: stages['Proposal'].id,
      ownerUserId: alexRep.id,
      title: 'Acme Subsidiary Onboarding & API Add-on',
      value: 24000,
      probability: 70,
      expectedCloseDate: new Date('2026-12-15'),
      notes: 'Sent formal quotation QT-2026-0001 with 10% volume discount.',
    },
    {
      customerId: customerNovus.id,
      stageId: stages['Qualified'].id,
      ownerUserId: sophiaRep.id,
      title: 'Novus High-Frequency Analytics License',
      value: 19500,
      probability: 50,
      expectedCloseDate: new Date('2027-01-10'),
      notes: 'Architecture team approved benchmark test results.',
    },
    {
      customerId: customerVanguard.id,
      stageId: stages['Contacted'].id,
      ownerUserId: sophiaRep.id,
      title: 'Telehealth Integration Pilot Module',
      value: 14000,
      probability: 25,
      expectedCloseDate: new Date('2027-01-25'),
    },
    {
      customerId: customerAcme.id,
      stageId: stages['New'].id,
      ownerUserId: alexRep.id,
      title: 'Acme Logistics Tracking Connector',
      value: 9500,
      probability: 10,
      expectedCloseDate: new Date('2027-02-14'),
    },
    {
      customerId: customerNovus.id,
      stageId: stages['Lost'].id,
      ownerUserId: alexRep.id,
      title: 'Novus Experimental Internal Sandbox',
      value: 12000,
      probability: 0,
      closedAt: new Date('2026-09-30'),
      winLossReason: 'Client postponed non-core experimentation due to Q3 budget reprioritization',
    },
  ];

  const createdDeals = [];
  for (const d of dealsData) {
    const deal = await prisma.deal.create({
      data: {
        organizationId: apexOrg.id,
        ...d,
      },
    });
    createdDeals.push(deal);
  }

  // 8. Create Quotations with Line Items
  const quoteAcme = await prisma.quotation.create({
    data: {
      organizationId: apexOrg.id,
      customerId: customerAcme.id,
      dealId: createdDeals[3].id, // Proposal deal
      createdById: alexRep.id,
      quotationNumber: 'QT-2026-0001',
      status: 'SENT',
      issueDate: new Date(),
      expiryDate: new Date('2026-12-31'),
      subtotal: 22700,
      discountTotal: 2270, // 10% discount
      taxTotal: 1736.55,
      grandTotal: 22166.55,
      notes: 'Includes first-year 24/7 dedicated engineering support.',
      terms: 'Payment term: Net 30. Delivery within 14 business days of signing.',
      items: {
        create: [
          {
            productId: products[0].id,
            description: 'Apex Core SaaS Platform License (Annual)',
            quantity: 1,
            unitPrice: 14500,
            discountPercentage: 10,
            taxRate: 8.5,
            lineTotal: 14159.25,
          },
          {
            productId: products[1].id,
            description: 'Enterprise Guided Implementation & Migration',
            quantity: 1,
            unitPrice: 5000,
            discountPercentage: 10,
            taxRate: 8.5,
            lineTotal: 4882.5,
          },
          {
            productId: products[2].id,
            description: '24/7 Dedicated Technical Support SLA',
            quantity: 1,
            unitPrice: 3200,
            discountPercentage: 10,
            taxRate: 8.5,
            lineTotal: 3124.8,
          },
        ],
      },
    },
  });

  // 9. Create Leads
  const leadsData = [
    {
      firstName: 'Jonathan',
      lastName: 'Drake',
      companyName: 'Quantum Dynamics Corp',
      email: 'jdrake@quantumdynamics.example.com',
      phone: '+1 (415) 555-0188',
      source: 'WEBSITE',
      status: 'QUALIFIED',
      priority: 'HIGH',
      estimatedValue: 35000,
      assignedUserId: alexRep.id,
      notes: 'Inbound demo requested from corporate portal. 200 user seats needed.',
    },
    {
      firstName: 'Rachel',
      lastName: 'Kowalski',
      companyName: 'Starlight Retail Networks',
      email: 'r.kowalski@starlightretail.example.com',
      phone: '+1 (206) 555-0177',
      source: 'REFERRAL',
      status: 'CONTACTED',
      priority: 'URGENT',
      estimatedValue: 52000,
      assignedUserId: sophiaRep.id,
      notes: 'Referred by Acme VP. Looking to switch from legacy Salesforce instance.',
    },
    {
      firstName: 'Carlos',
      lastName: 'Mendez',
      companyName: 'Andes Logistics Global',
      email: 'carlos.m@andeslogistics.example.com',
      phone: '+1 (786) 555-0133',
      source: 'TRADE_SHOW',
      status: 'NEW',
      priority: 'MEDIUM',
      estimatedValue: 18500,
      assignedUserId: alexRep.id,
      notes: 'Met at SaaStr Annual. Interested in API endpoints and quotation generation.',
    },
    {
      firstName: 'Claire',
      lastName: 'Beaufort',
      companyName: 'Nexus BioPharma',
      email: 'cbeaufort@nexusbio.example.com',
      phone: '+1 (617) 555-0191',
      source: 'SOCIAL',
      status: 'NEW',
      priority: 'MEDIUM',
      estimatedValue: 26000,
      assignedUserId: sophiaRep.id,
      notes: 'Engaged through LinkedIn campaign regarding compliance-ready CRM workflows.',
    },
    {
      firstName: 'Benjamin',
      lastName: 'Wu',
      companyName: 'AeroTech Systems',
      email: 'bwu@aerotech.example.com',
      phone: '+1 (303) 555-0164',
      source: 'COLD_CALL',
      status: 'QUALIFIED',
      priority: 'HIGH',
      estimatedValue: 44000,
      assignedUserId: alexRep.id,
      notes: 'Budget pre-approved for Q1. Scheduling team capability walkthrough.',
    },
    {
      firstName: 'Jessica',
      lastName: 'Alvarez',
      companyName: 'Summit Capital Partners',
      email: 'jalvarez@summitcap.example.com',
      phone: '+1 (312) 555-0129',
      source: 'WEBSITE',
      status: 'CONVERTED',
      priority: 'URGENT',
      estimatedValue: 48500,
      assignedUserId: alexRep.id,
      convertedCustomerId: customerAcme.id,
      convertedDealId: createdDeals[0].id,
      convertedAt: new Date('2026-11-01'),
      notes: 'Successfully converted to customer and enterprise contract.',
    },
  ];

  for (const l of leadsData) {
    await prisma.lead.create({
      data: {
        organizationId: apexOrg.id,
        ...l,
      },
    });
  }

  // 10. Create Scheduled Activities & Follow-ups
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);

  const inThreeDays = new Date();
  inThreeDays.setDate(inThreeDays.getDate() + 3);
  inThreeDays.setHours(14, 30, 0, 0);

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(11, 0, 0, 0);

  await prisma.activity.createMany({
    data: [
      {
        organizationId: apexOrg.id,
        userId: alexRep.id,
        customerId: customerVanguard.id,
        dealId: createdDeals[2].id,
        type: 'MEETING',
        subject: 'Contract Clarification Call with Legal & Procurement',
        description: 'Review indemnity clauses and multi-year payment schedule with Dr. Holloway.',
        scheduledAt: tomorrow,
        status: 'PENDING',
      },
      {
        organizationId: apexOrg.id,
        userId: sophiaRep.id,
        customerId: customerNovus.id,
        dealId: createdDeals[4].id,
        type: 'CALL',
        subject: 'Technical Q&A on Benchmark Analytics Latency',
        description: 'Walk through real-time query throughput with Novus VP of Engineering.',
        scheduledAt: inThreeDays,
        status: 'PENDING',
      },
      {
        organizationId: apexOrg.id,
        userId: alexRep.id,
        customerId: customerAcme.id,
        type: 'EMAIL',
        subject: 'Q4 Customer Success Check-in & Review',
        description: 'Follow up on successful onboarding and schedule quarterly business review.',
        scheduledAt: yesterday,
        status: 'COMPLETED',
        completedAt: yesterday,
      },
    ],
  });

  // 11. Create Notifications
  await prisma.notification.createMany({
    data: [
      {
        organizationId: apexOrg.id,
        userId: alexRep.id,
        title: 'New Lead Assigned',
        message: 'Benjamin Wu from AeroTech Systems has been assigned to you.',
        entityType: 'LEAD',
        isRead: false,
      },
      {
        organizationId: apexOrg.id,
        userId: alexRep.id,
        title: 'Quotation Viewed',
        message: 'Acme Corporation has reviewed quotation QT-2026-0001.',
        entityType: 'QUOTATION',
        isRead: false,
      },
      {
        organizationId: apexOrg.id,
        userId: salesManager.id,
        title: 'Deal Won: $62,000',
        message: 'Sophia Chen closed Novus Secure Cloud Migration Project.',
        entityType: 'DEAL',
        isRead: true,
      },
    ],
  });

  // 12. Create Sales Targets
  const q4Start = new Date('2026-10-01');
  const q4End = new Date('2026-12-31');

  await prisma.salesTarget.create({
    data: {
      organizationId: apexOrg.id,
      userId: alexRep.id,
      period: 'QUARTERLY',
      startDate: q4Start,
      endDate: q4End,
      revenueTarget: 100000,
      achievedRevenue: 48500,
      dealCountTarget: 4,
      achievedDeals: 1,
    },
  });

  await prisma.salesTarget.create({
    data: {
      organizationId: apexOrg.id,
      userId: sophiaRep.id,
      period: 'QUARTERLY',
      startDate: q4Start,
      endDate: q4End,
      revenueTarget: 100000,
      achievedRevenue: 62000,
      dealCountTarget: 4,
      achievedDeals: 1,
    },
  });

  console.log('✓ Seeding completed successfully!');
  console.log('\nDefault Test Credentials:');
  console.log('  Super Admin:    superadmin@salesflow.com    / SalesFlow2026!');
  console.log('  Company Admin:  admin@apexsolutions.com     / SalesFlow2026!');
  console.log('  Sales Manager:  manager@apexsolutions.com   / SalesFlow2026!');
  console.log('  Sales Rep 1:    alex.reed@apexsolutions.com / SalesFlow2026!');
  console.log('  Sales Rep 2:    sophia.chen@apexsolutions.com / SalesFlow2026!');
  console.log('  Isolated Org:   admin@horizonlogistics.com  / SalesFlow2026!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
