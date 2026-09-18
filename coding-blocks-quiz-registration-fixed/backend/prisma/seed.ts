import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const prisma = new PrismaClient();
async function main() {
  const passwordHash = await bcrypt.hash('CodingBlocks@123', 12);
  const user = await prisma.user.upsert({
    where: { email: 'demo@codingblocks.com' },
    update: {},
    create: { name: 'Coding Blocks Demo', email: 'demo@codingblocks.com', passwordHash }
  });
  const existing = await prisma.presentation.findFirst({ where: { ownerId: user.id } });
  if (!existing) {
    await prisma.presentation.create({
      data: {
        ownerId: user.id,
        title: 'Welcome to Coding Blocks Live',
        description: 'Demo interactive presentation',
        slides: { create: [
          { order: 0, type: 'CONTENT', title: 'Coding Blocks Live', body: 'Interactive learning, quizzes and live audience engagement.' },
          { order: 1, type: 'POLL', title: 'Which skill are you learning?', options: ['DSA', 'Web Development', 'AI/ML', 'System Design'] },
          { order: 2, type: 'QUIZ', title: 'What is the time complexity of binary search?', options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'], settings: { correctIndex: 1, points: 100, explanation: 'Binary search halves the search space each step.' } }
        ]}
      }
    });
  }
}
main().finally(() => prisma.$disconnect());
