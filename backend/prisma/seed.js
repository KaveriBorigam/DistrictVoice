const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const password = await bcrypt.hash('Admin@123', 10);

  const fixedAdmins = [
    {
      name: 'Admin 1 - District Collector',
      email: 'admin1@nirmal.gov.in',
      phone: '9000000001',
      password,
      role: 'ADMIN',
      mandal: 'Nirmal'
    },
    {
      name: 'Admin 2 - Joint Collector',
      email: 'admin2@nirmal.gov.in',
      phone: '9000000002',
      password,
      role: 'ADMIN',
      mandal: 'Nirmal'
    },
    {
      name: 'Admin 3 - Grievance Head',
      email: 'admin3@nirmal.gov.in',
      phone: '9000000003',
      password,
      role: 'ADMIN',
      mandal: 'Nirmal'
    },
    {
      name: 'Admin 4 - IT & Analytics Officer',
      email: 'admin4@nirmal.gov.in',
      phone: '9000000004',
      password,
      role: 'ADMIN',
      mandal: 'Nirmal'
    }
  ];

  for (const admin of fixedAdmins) {
    await prisma.user.upsert({
      where: { email: admin.email },
      update: {},
      create: admin
    });
  }

  console.log('4 fixed admin accounts seeded. Default password: Admin@123');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());