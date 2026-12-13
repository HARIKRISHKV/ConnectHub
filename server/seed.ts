import { prisma } from './prisma.ts';

// Non-loginable sentinel hash for community showcase profiles so no plaintext passwords exist in source
const SEEDED_LOCKED_HASH = '!SEEDED_COMMUNITY_PROFILE';

export async function seedDatabaseIfEmpty(): Promise<void> {
  const existingCount = await prisma.user.count();
  if (existingCount > 0) {
    return;
  }

  console.log('[ConnectHub] Seeding initial SQLite community data...');

  const aarav = await prisma.user.create({
    data: {
      username: 'aarav_sharma',
      email: 'aarav.sharma@connecthub.edu',
      passwordHash: SEEDED_LOCKED_HASH,
      fullName: 'Aarav Sharma',
      headline: 'BCA Final Year · Systems & Linux Kernel Enthusiast',
      bio: 'Building full-stack software and diving deep into Operating Systems, process scheduling, and memory management. Always happy to discuss C, TypeScript, and clean architecture.',
      location: 'Bengaluru, India',
      website: 'https://github.com',
      avatarUrl: '/src/assets/images/avatar_aarav_1797183729630.jpg',
      coverUrl: '/src/assets/images/cover_campus_tech_1797183728762.jpg',
      role: 'USER',
    },
  });

  const priya = await prisma.user.create({
    data: {
      username: 'priya_nair',
      email: 'priya.nair@connecthub.edu',
      passwordHash: SEEDED_LOCKED_HASH,
      fullName: 'Priya Nair',
      headline: 'Product Designer & Frontend Engineer · BCA Honors',
      bio: 'Designing calm, human-centered web tools and accessible design systems. Leading the campus UI/UX study circle this semester.',
      location: 'Kochi, India',
      website: 'https://dribbble.com',
      avatarUrl: '/src/assets/images/avatar_priya_1797183729523.jpg',
      coverUrl: '/src/assets/images/cover_campus_tech_1797183728762.jpg',
      role: 'USER',
    },
  });

  const rohan = await prisma.user.create({
    data: {
      username: 'rohan_deshmukh',
      email: 'rohan.deshmukh@connecthub.edu',
      passwordHash: SEEDED_LOCKED_HASH,
      fullName: 'Rohan Deshmukh',
      headline: 'Full-Stack Developer & Teaching Assistant',
      bio: 'Helping undergraduates bridge theory and production code—from POSIX threads and sockets to Express, Prisma, and WebSockets.',
      location: 'Pune, India',
      website: 'https://nodejs.org',
      avatarUrl: '/src/assets/images/avatar_rohan_1797183728773.jpg',
      coverUrl: '/src/assets/images/cover_campus_tech_1797183728762.jpg',
      role: 'USER',
    },
  });

  const meera = await prisma.user.create({
    data: {
      username: 'meera_krishnan',
      email: 'meera.krishnan@connecthub.edu',
      passwordHash: SEEDED_LOCKED_HASH,
      fullName: 'Meera Krishnan',
      headline: 'Database Systems & Cloud Architecture Student',
      bio: 'Exploring SQLite internals, B-tree indexing, and relational data modeling. Co-organizer of the Winter Campus Hackathon.',
      location: 'Chennai, India',
      website: '',
      avatarUrl: '',
      coverUrl: '/src/assets/images/cover_campus_tech_1797183728762.jpg',
      role: 'USER',
    },
  });

  const dev = await prisma.user.create({
    data: {
      username: 'dev_patel',
      email: 'dev.patel@connecthub.edu',
      passwordHash: SEEDED_LOCKED_HASH,
      fullName: 'Dev Patel',
      headline: 'Cybersecurity & Networking Club Lead',
      bio: 'Focused on web security, TLS handshakes, password hashing, and secure API architecture. Sharing weekly lab notes here.',
      location: 'Ahmedabad, India',
      website: '',
      avatarUrl: '',
      coverUrl: '',
      role: 'USER',
    },
  });

  // Follow relationships
  const followPairs: Array<[string, string]> = [
    [aarav.id, priya.id],
    [aarav.id, rohan.id],
    [aarav.id, meera.id],
    [priya.id, aarav.id],
    [priya.id, rohan.id],
    [priya.id, dev.id],
    [rohan.id, aarav.id],
    [rohan.id, priya.id],
    [rohan.id, meera.id],
    [meera.id, aarav.id],
    [meera.id, priya.id],
    [dev.id, rohan.id],
    [dev.id, aarav.id],
  ];

  for (const [followerId, followingId] of followPairs) {
    await prisma.follow.create({ data: { followerId, followingId } });
  }

  // Seed posts
  const now = Date.now();
  const hour = 3600 * 1000;

  const post1 = await prisma.post.create({
    data: {
      authorId: aarav.id,
      content:
        'Mapped out round-robin vs. multi-level feedback queue CPU scheduling on paper before coding our Operating Systems lab simulator. Visualizing context-switch overhead makes quantum tuning click immediately.',
      imageUrl: '/src/assets/images/post_os_desk_1797183730796.jpg',
      visibility: 'PUBLIC',
      shareCount: 4,
      createdAt: new Date(now - 2 * hour),
    },
  });

  const post2 = await prisma.post.create({
    data: {
      authorId: priya.id,
      content:
        'Great afternoon collaborating with the BCA project cohort in the south library studio! We finalized our component spacing tokens, keyboard focus states, and real-time messaging layout ahead of next week’s demonstration.',
      imageUrl: '/src/assets/images/post_hackathon_team_1797183729592.jpg',
      visibility: 'PUBLIC',
      shareCount: 6,
      createdAt: new Date(now - 5 * hour),
    },
  });

  const post3 = await prisma.post.create({
    data: {
      authorId: rohan.id,
      content:
        'Quick tip for anyone preparing their Operating Systems viva: be ready to explain how non-blocking I/O and epoll/kqueue let a single Node.js event loop multiplex thousands of concurrent Socket.IO connections without spawning a thread per client.',
      imageUrl: '',
      visibility: 'PUBLIC',
      shareCount: 9,
      createdAt: new Date(now - 9 * hour),
    },
  });

  const post4 = await prisma.post.create({
    data: {
      authorId: meera.id,
      content:
        'Switched our local SQLite database to WAL (Write-Ahead Logging) mode with Prisma ORM today. Concurrent reads during message bursts stay fast and clean without locking errors.',
      imageUrl: '',
      visibility: 'PUBLIC',
      shareCount: 3,
      createdAt: new Date(now - 18 * hour),
    },
  });

  const post5 = await prisma.post.create({
    data: {
      authorId: dev.id,
      content:
        'Security checklist before shipping any student web project: always hash passwords with bcrypt, verify JWT signatures server-side on every protected route, validate upload MIME types, and confine file paths to the uploads folder.',
      imageUrl: '',
      visibility: 'PUBLIC',
      shareCount: 7,
      createdAt: new Date(now - 26 * hour),
    },
  });

  // Seed Likes
  const likesData: Array<[string, string]> = [
    [priya.id, post1.id],
    [rohan.id, post1.id],
    [meera.id, post1.id],
    [dev.id, post1.id],
    [aarav.id, post2.id],
    [rohan.id, post2.id],
    [meera.id, post2.id],
    [aarav.id, post3.id],
    [priya.id, post3.id],
    [dev.id, post3.id],
    [aarav.id, post4.id],
    [rohan.id, post5.id],
    [priya.id, post5.id],
  ];

  for (const [userId, postId] of likesData) {
    await prisma.like.create({ data: { userId, postId } });
  }

  // Seed Comments
  await prisma.comment.createMany({
    data: [
      {
        postId: post1.id,
        authorId: priya.id,
        content: 'Those hand-drawn Gantt charts are super clean! Are you sharing the notes before Friday’s lab?',
        createdAt: new Date(now - 90 * 60 * 1000),
      },
      {
        postId: post1.id,
        authorId: rohan.id,
        content: 'Nice breakdown. Try measuring average turnaround time with quantum = 2ms vs 8ms as well.',
        createdAt: new Date(now - 50 * 60 * 1000),
      },
      {
        postId: post2.id,
        authorId: aarav.id,
        content: 'The white and cool-gray palette looks genuinely sharp. Excited to test the Socket.IO chat together.',
        createdAt: new Date(now - 4 * hour),
      },
      {
        postId: post3.id,
        authorId: meera.id,
        content: 'Bookmarked this! Connecting OS I/O multiplexing directly to WebSockets is a great talking point.',
        createdAt: new Date(now - 7 * hour),
      },
    ],
  });

  // Seed Bookmarks
  await prisma.bookmark.createMany({
    data: [
      { userId: aarav.id, postId: post3.id },
      { userId: priya.id, postId: post5.id },
      { userId: meera.id, postId: post3.id },
    ],
  });

  // Seed one sample report so Admin Dashboard moderation queue has live data to demonstrate
  await prisma.report.create({
    data: {
      reporterId: dev.id,
      postId: post4.id,
      reason: 'Needs Technical Review',
      details: 'Sample moderation queue item created during database seed so administrators can test reviewing or dismissing reports.',
      status: 'PENDING',
    },
  });

  console.log('[ConnectHub] Initial SQLite seed complete.');
}
