import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient();

function calcLevel(currentLevel: number, result: 'WIN' | 'DRAW' | 'LOSS', avgOpponentLevel: number, attitude: number, goalsReceived = 0): number {
  const K = 20;
  const expected = 1 / (1 + Math.pow(10, (avgOpponentLevel - currentLevel) / 50));
  const actual = result === 'WIN' ? 1 : result === 'DRAW' ? 0.5 : 0;
  let delta = K * (actual - expected);
  if (attitude >= 4) delta += 0.3;
  else if (attitude <= 2) delta -= 0.5;
  if (goalsReceived > 0) delta -= goalsReceived * 0.2;
  return Math.max(1, Math.min(100, currentLevel + delta));
}

function daysAgo(n: number, hour = 20): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d;
}

function daysFromNow(n: number, hour = 19): Date {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, 0, 0, 0);
  return d;
}

function minutesFromNow(n: number): Date {
  return new Date(Date.now() + n * 60 * 1000);
}

async function main() {
  console.log('ðŸŒ± Seeding PitchUp...');

  // â”€â”€ Campos â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [sonMoix, sonCladera, arenal] = await Promise.all([
    prisma.field.upsert({
      where: { id: 'field-son-moix' },
      update: {},
      create: {
        id: 'field-son-moix',
        name: 'Son Moix',
        address: 'Carrer Ignasi Furió, 07011 Palma',
        latitude: 39.5776,
        longitude: 2.6298,
        surfaceType: 'ARTIFICIAL_GRASS',
      },
    }),
    prisma.field.upsert({
      where: { id: 'field-son-cladera' },
      update: {},
      create: {
        id: 'field-son-cladera',
        name: 'Son Cladera Sport',
        address: 'Carrer Francesc SalvÃ  i Simó, 07009 Palma',
        latitude: 39.5920,
        longitude: 2.6410,
        surfaceType: 'FUTSAL',
      },
    }),
    prisma.field.upsert({
      where: { id: 'field-arenal' },
      update: {},
      create: {
        id: 'field-arenal',
        name: "Poliesportiu s'Arenal",
        address: "Carrer Costa i Llobera, 07600 s'Arenal",
        latitude: 39.5021,
        longitude: 2.7444,
        surfaceType: 'ARTIFICIAL_GRASS',
      },
    }),
  ]);

  // â”€â”€ Admin / Organizador â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const organizer = await prisma.user.upsert({
    where: { email: 'admin@pitchup.app' },
    update: { isOrganizer: true, isAdmin: true },
    create: {
      email: 'admin@pitchup.app',
      googleId: `mock_admin_${uuidv4()}`,
      name: 'Admin PitchUp',
      isOrganizer: true,
      isAdmin: true,
      level: 50,
      attitude: 5,
      walletBalance: 100,
    },
  });

  // â”€â”€ 25 jugadores de prueba â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const playerData = [
    { email: 'player1@test.com',  name: 'Carlos García',     position: 'FORWARD',             level: 52, attitude: 4.5, games: 18, wins: 11, draws: 4, losses: 3, goalsScored: 14, mvpNominations: 1, mvpWins: 1 },
    { email: 'player2@test.com',  name: 'David Martínez',    position: 'CENTER',           level: 38, attitude: 3.5, games: 12, wins: 6,  draws: 3, losses: 3, goalsScored: 2,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player3@test.com',  name: 'Pedro López',       position: 'GOALKEEPER',           level: 45, attitude: 4.0, games: 15, wins: 8,  draws: 4, losses: 3, goalsScored: 0,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player4@test.com',  name: 'Javier Sánchez',    position: 'LATERAL',             level: 29, attitude: 3.0, games: 9,  wins: 4,  draws: 2, losses: 3, goalsScored: 0,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player5@test.com',  name: 'Miguel Torres',     position: 'FORWARD',       level: 63, attitude: 4.8, games: 22, wins: 15, draws: 4, losses: 3, goalsScored: 20, mvpNominations: 2, mvpWins: 2 },
    { email: 'player6@test.com',  name: 'Alejandro Ruiz',    position: 'LATERAL',            level: 41, attitude: 4.0, games: 14, wins: 7,  draws: 3, losses: 4, goalsScored: 1,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player7@test.com',  name: 'Sergio Moreno',     position: 'LATERAL',               level: 58, attitude: 4.2, games: 20, wins: 13, draws: 4, losses: 3, goalsScored: 8,  mvpNominations: 1, mvpWins: 1 },
    { email: 'player8@test.com',  name: 'Diego Fernández',   position: 'LATERAL',          level: 33, attitude: 3.8, games: 10, wins: 5,  draws: 2, losses: 3, goalsScored: 0,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player9@test.com',  name: 'Raúl González',     position: 'CENTER', level: 67, attitude: 4.6, games: 25, wins: 17, draws: 5, losses: 3, goalsScored: 9,  mvpNominations: 2, mvpWins: 2 },
    { email: 'player10@test.com', name: 'Marcos Díaz',       position: 'FORWARD',              level: 22, attitude: 3.2, games: 7,  wins: 2,  draws: 3, losses: 2, goalsScored: 5,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player11@test.com', name: 'Iván Jiménez',      position: 'CENTER',           level: 48, attitude: 4.1, games: 16, wins: 9,  draws: 4, losses: 3, goalsScored: 2,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player12@test.com', name: 'Ã“scar Álvarez',     position: 'GOALKEEPER',           level: 71, attitude: 4.9, games: 30, wins: 20, draws: 7, losses: 3, goalsScored: 0,  mvpNominations: 1, mvpWins: 1 },
    { email: 'player13@test.com', name: 'Rubén Romero',      position: 'LATERAL',            level: 26, attitude: 3.5, games: 8,  wins: 3,  draws: 2, losses: 3, goalsScored: 0,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player14@test.com', name: 'Adrián Herrera',    position: 'LATERAL',               level: 55, attitude: 4.3, games: 19, wins: 11, draws: 5, losses: 3, goalsScored: 8,  mvpNominations: 1, mvpWins: 1 },
    { email: 'player15@test.com', name: 'Fernando Castro',   position: 'LATERAL',          level: 36, attitude: 3.7, games: 11, wins: 5,  draws: 3, losses: 3, goalsScored: 0,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player16@test.com', name: 'Pablo Ramos',       position: 'FORWARD',              level: 44, attitude: 4.0, games: 15, wins: 8,  draws: 3, losses: 4, goalsScored: 12, mvpNominations: 0, mvpWins: 0 },
    { email: 'player17@test.com', name: 'Antonio Vargas',    position: 'LATERAL',             level: 19, attitude: 2.8, games: 5,  wins: 1,  draws: 2, losses: 2, goalsScored: 0,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player18@test.com', name: 'Eduardo Santos',    position: 'CENTER', level: 60, attitude: 4.4, games: 21, wins: 13, draws: 5, losses: 3, goalsScored: 7,  mvpNominations: 1, mvpWins: 0 },
    { email: 'player19@test.com', name: 'Hugo Molina',       position: 'CENTER',           level: 31, attitude: 3.6, games: 9,  wins: 4,  draws: 2, losses: 3, goalsScored: 1,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player20@test.com', name: 'Álvaro Ortiz',      position: 'FORWARD',       level: 75, attitude: 5.0, games: 35, wins: 24, draws: 8, losses: 3, goalsScored: 32, mvpNominations: 2, mvpWins: 2 },
    { email: 'player21@test.com', name: 'Nicolás Vega',      position: 'LATERAL',            level: 17, attitude: 3.0, games: 4,  wins: 1,  draws: 1, losses: 2, goalsScored: 0,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player22@test.com', name: 'Tomás Guerrero',    position: 'LATERAL',               level: 50, attitude: 4.2, games: 17, wins: 9,  draws: 4, losses: 4, goalsScored: 7,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player23@test.com', name: 'Samuel Reyes',      position: 'LATERAL',          level: 39, attitude: 3.9, games: 13, wins: 7,  draws: 3, losses: 3, goalsScored: 0,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player24@test.com', name: 'Víctor Navarro',    position: 'GOALKEEPER',           level: 28, attitude: 3.4, games: 8,  wins: 3,  draws: 2, losses: 3, goalsScored: 0,  mvpNominations: 0, mvpWins: 0 },
    { email: 'player25@test.com', name: 'Lorenzo Suárez',    position: 'FORWARD',              level: 64, attitude: 4.7, games: 23, wins: 15, draws: 5, losses: 3, goalsScored: 18, mvpNominations: 0, mvpWins: 0 },
  ];

  const players = await Promise.all(
    playerData.map((p, i) =>
      prisma.user.upsert({
        where: { email: p.email },
        update: {
          level: p.level,
          attitude: p.attitude,
          gamesPlayed: p.games,
          wins: p.wins,
          draws: p.draws,
          losses: p.losses,
          goalsScored: p.goalsScored,
          mvpNominations: p.mvpNominations,
          mvpWins: p.mvpWins,
        },
        create: {
          email: p.email,
          googleId: `mock_player_${i + 1}_${uuidv4()}`,
          name: p.name,
          position: p.position as any,
          level: p.level,
          attitude: p.attitude,
          walletBalance: 20,
          gamesPlayed: p.games,
          wins: p.wins,
          draws: p.draws,
          losses: p.losses,
          goalsScored: p.goalsScored,
          mvpNominations: p.mvpNominations,
          mvpWins: p.mvpWins,
        },
      })
    )
  );

  // â”€â”€ Partidos completados con estadísticas â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  type PastMatch = {
    id: string;
    field: typeof sonMoix;
    date: Date;
    title: string;
    team1: typeof players[0][];
    team2: typeof players[0][];
    score: [number, number];
  };

  const pastMatches: PastMatch[] = [
    // â”€â”€ Hoy (mañana) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    {
      id: 'event-today-1',
      field: sonMoix,
      date: daysAgo(0, 9),
      title: 'Mañanero - Son Moix',
      team1: [players[0], players[2], players[4], players[6], players[8],  players[10], players[12]],
      team2: [players[1], players[3], players[5], players[7], players[9],  players[11], players[13]],
      score: [3, 1],
    },
    {
      id: 'event-today-2',
      field: arenal,
      date: daysAgo(0, 11),
      title: "Pachanga Mañana - s'Arenal",
      team1: [players[14], players[16], players[18], players[20], players[22], players[24]],
      team2: [players[15], players[17], players[19], players[21], players[23], players[0]],
      score: [2, 2],
    },
    // â”€â”€ Ayer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    {
      id: 'event-yday-1',
      field: sonCladera,
      date: daysAgo(1, 17),
      title: 'Tarde de Son Cladera',
      team1: [players[4],  players[6],  players[8],  players[10], players[12], players[14], players[16]],
      team2: [players[5],  players[7],  players[9],  players[11], players[13], players[15], players[17]],
      score: [1, 4],
    },
    {
      id: 'event-yday-2',
      field: sonMoix,
      date: daysAgo(1, 20),
      title: 'Noche de Son Moix',
      team1: [players[18], players[20], players[22], players[24], players[2], players[4], players[6]],
      team2: [players[19], players[21], players[23], players[1],  players[3], players[5], players[7]],
      score: [3, 3],
    },
    // â”€â”€ Semanas anteriores â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    {
      id: 'event-past-1',
      field: sonMoix,
      date: daysAgo(28, 20),
      title: 'Pachanga Diaria - Son Moix',
      team1: [players[0], players[2], players[4], players[6], players[8],  players[10], players[12]],
      team2: [players[1], players[3], players[5], players[7], players[9],  players[11], players[13]],
      score: [4, 2],
    },
    {
      id: 'event-past-2',
      field: arenal,
      date: daysAgo(21, 19),
      title: "Tarde de fútbol - s'Arenal",
      team1: [players[14], players[16], players[18], players[20], players[22], players[24], players[2]],
      team2: [players[15], players[17], players[19], players[21], players[23], players[0],  players[4]],
      score: [3, 3],
    },
    {
      id: 'event-past-3',
      field: sonCladera,
      date: daysAgo(14, 21),
      title: 'Pachanga Diaria - Son Cladera',
      team1: [players[0], players[1], players[6], players[7], players[12], players[13], players[18]],
      team2: [players[2], players[3], players[8], players[9], players[14], players[15], players[20]],
      score: [5, 1],
    },
    {
      id: 'event-past-4',
      field: sonMoix,
      date: daysAgo(7, 20),
      title: 'Viernes de Son Moix',
      team1: [players[4], players[5], players[10], players[11], players[16], players[17], players[22]],
      team2: [players[6], players[7], players[12], players[13], players[18], players[19], players[24]],
      score: [2, 3],
    },
    {
      id: 'event-past-5',
      field: arenal,
      date: daysAgo(3, 19),
      title: "Tarde de s'Arenal",
      team1: [players[8], players[9], players[14], players[15], players[20], players[21], players[0]],
      team2: [players[10], players[11], players[16], players[17], players[22], players[23], players[2]],
      score: [4, 4],
    },
  ];

  for (const match of pastMatches) {
    const end = new Date(match.date.getTime() + 60 * 60 * 1000);

    await prisma.event.upsert({
      where: { id: match.id },
      update: { status: 'COMPLETED', team1Score: match.score[0], team2Score: match.score[1] },
      create: {
        id: match.id,
        fieldId: match.field.id,
        organizerId: organizer.id,
        type: 'DAILY',
        title: match.title,
        date: match.date,
        startTime: match.date,
        endTime: end,
        maxPlayers: 14,
        minPlayers: 12,
        pricePerPerson: 6,
        status: 'COMPLETED',
        qrCode: uuidv4(),
        team1Score: match.score[0],
        team2Score: match.score[1],
        resultsEnteredAt: end,
      },
    });

    const [t1Score, t2Score] = match.score;
    const t1Result: 'WIN' | 'DRAW' | 'LOSS' = t1Score > t2Score ? 'WIN' : t1Score === t2Score ? 'DRAW' : 'LOSS';
    const t2Result: 'WIN' | 'DRAW' | 'LOSS' = t2Score > t1Score ? 'WIN' : t1Score === t2Score ? 'DRAW' : 'LOSS';

    const avgT1Level = match.team1.reduce((s, p) => s + p.level, 0) / match.team1.length;
    const avgT2Level = match.team2.reduce((s, p) => s + p.level, 0) / match.team2.length;

    // MVP: jugador del equipo ganador con nivel más alto (o primer jugador en empate)
    const winningTeam = t1Result === 'WIN' ? match.team1 : t2Result === 'WIN' ? match.team2 : match.team1;
    const mvpPlayer = winningTeam.reduce((best, p) => (p.level > best.level ? p : best), winningTeam[0]);

    const allParticipants = [
      ...match.team1.map(p => ({ player: p, team: 1, result: t1Result, avgOpp: avgT2Level })),
      ...match.team2.map(p => ({ player: p, team: 2, result: t2Result, avgOpp: avgT1Level })),
    ];

    for (const { player, team, result, avgOpp } of allParticipants) {
      const isGK = player.position === 'GOALKEEPER';
      const goalsReceived = isGK ? (team === 1 ? t2Score : t1Score) : 0;
      const attitude = Math.min(5, Math.max(1, Math.round(player.attitude)));
      const isMvp = player.id === mvpPlayer.id;
      const levelBefore = player.level;
      const levelAfter = calcLevel(levelBefore, result, avgOpp, attitude, isGK ? goalsReceived : 0);

      try {
        await prisma.statistics.upsert({
          where: { userId_eventId: { userId: player.id, eventId: match.id } },
          update: {},
          create: {
            userId: player.id,
            eventId: match.id,
            result,
            goalsReceived,
            attitudeRating: attitude,
            mvpNominated: isMvp,
            mvpWon: isMvp,
            levelBefore,
            levelAfter,
          },
        });

        await prisma.booking.upsert({
          where: { eventId_userId: { eventId: match.id, userId: player.id } },
          update: {},
          create: {
            eventId: match.id,
            userId: player.id,
            status: 'CONFIRMED',
            team: team === 1 ? 'TEAM1' : 'TEAM2',
            paymentMethod: 'WALLET',
            paymentStatus: 'PAID',
            amountPaid: 6,
            checkedIn: true,
            checkInTime: match.date,
          },
        });
      } catch {
        // ya existe â€” continuar
      }
    }
  }

  // â”€â”€ Partido de hoy SIN resultado (terminó hace 1h, admin debe introducir marcador) â”€â”€
  {
    const start = minutesFromNow(-90); // empezó hace 90 min
    const end   = minutesFromNow(-30); // terminó hace 30 min
    const eventId = 'event-today-no-result';
    await prisma.event.upsert({
      where: { id: eventId },
      update: { startTime: start, endTime: end, date: start, status: 'COMPLETED' },
      create: {
        id: eventId,
        fieldId: sonMoix.id,
        organizerId: organizer.id,
        type: 'DAILY',
        title: 'â³ Resultado pendiente - Son Moix',
        description: 'El partido ya terminó. El admin debe introducir el resultado.',
        date: start,
        startTime: start,
        endTime: end,
        maxPlayers: 14,
        minPlayers: 10,
        pricePerPerson: 6,
        status: 'COMPLETED',
        qrCode: uuidv4(),
        // team1Score / team2Score / resultsEnteredAt son null â†’ admin los introduce
      },
    });
    // Bookings confirmados para 10 jugadores (teams no asignados â€” admin los asigna al introducir resultado)
    const participantes = players.slice(0, 10);
    for (const p of participantes) {
      await prisma.booking.upsert({
        where: { eventId_userId: { eventId, userId: p.id } },
        update: {},
        create: {
          eventId,
          userId: p.id,
          status: 'CONFIRMED',
          team: 'UNASSIGNED',
          paymentMethod: 'WALLET',
          paymentStatus: 'PAID',
          amountPaid: 6,
          checkedIn: true,
          checkInTime: start,
        },
      });
    }
    console.log('   âœ… Partido sin resultado creado (event-today-no-result)');
  }

  // â”€â”€ Partido EN CURSO ahora mismo â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    const start = minutesFromNow(-25); // empezó hace 25 min
    const end   = minutesFromNow(35);  // termina en 35 min
    const eventId = 'event-in-progress';
    await prisma.event.upsert({
      where: { id: eventId },
      update: { startTime: start, endTime: end, date: start, status: 'IN_PROGRESS' },
      create: {
        id: eventId,
        fieldId: sonCladera.id,
        organizerId: organizer.id,
        type: 'DAILY',
        title: 'ðŸŸ¢ En juego ahora - Son Cladera',
        description: 'Partido en curso. El admin introducirá el resultado al terminar.',
        date: start,
        startTime: start,
        endTime: end,
        maxPlayers: 14,
        minPlayers: 10,
        pricePerPerson: 7,
        status: 'IN_PROGRESS',
        qrCode: uuidv4(),
      },
    });
    const participantes = [
      ...players.slice(5, 12),   // TEAM1
      ...players.slice(12, 19),  // TEAM2
    ];
    const teams: ('TEAM1' | 'TEAM2')[] = [
      'TEAM1','TEAM1','TEAM1','TEAM1','TEAM1','TEAM1','TEAM1',
      'TEAM2','TEAM2','TEAM2','TEAM2','TEAM2','TEAM2','TEAM2',
    ];
    for (let i = 0; i < participantes.length; i++) {
      await prisma.booking.upsert({
        where: { eventId_userId: { eventId, userId: participantes[i].id } },
        update: {},
        create: {
          eventId,
          userId: participantes[i].id,
          status: 'CONFIRMED',
          team: teams[i],
          paymentMethod: 'WALLET',
          paymentStatus: 'PAID',
          amountPaid: 7,
          checkedIn: true,
          checkInTime: start,
        },
      });
    }
    console.log('   âœ… Partido en curso creado (event-in-progress)');
  }

  // â”€â”€ Eventos futuros (próximos 14 días) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const futureEvents = [
    { id: 'event-test-1', fieldId: sonMoix.id,     day: 1, hour: 19, title: 'Pachanga Diaria - Son Moix',     price: 6 },
    { id: 'event-test-2', fieldId: arenal.id,      day: 2, hour: 20, title: "Tarde de s'Arenal",               price: 6 },
    { id: 'event-test-3', fieldId: sonCladera.id,  day: 3, hour: 21, title: 'Noche de Son Cladera',           price: 7 },
    { id: 'event-test-4', fieldId: sonMoix.id,     day: 5, hour: 19, title: 'Pachanga del Fin de Semana',     price: 6 },
    { id: 'event-test-5', fieldId: arenal.id,      day: 7, hour: 20, title: "Domingo en s'Arenal",            price: 6 },
    { id: 'event-test-6', fieldId: sonCladera.id,  day: 9, hour: 19, title: 'Son Cladera Midweek',            price: 7 },
    { id: 'event-test-7', fieldId: sonMoix.id,     day: 11, hour: 20, title: 'Son Moix Express',              price: 6 },
    { id: 'event-test-8', fieldId: arenal.id,      day: 14, hour: 19, title: "Gran Pachanga s'Arenal",        price: 6 },
  ];

  for (const ev of futureEvents) {
    const start = daysFromNow(ev.day, ev.hour);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    await prisma.event.upsert({
      where: { id: ev.id },
      update: { startTime: start, endTime: end, date: start },
      create: {
        id: ev.id,
        fieldId: ev.fieldId,
        organizerId: organizer.id,
        type: 'DAILY',
        title: ev.title,
        description: 'Partido de fútbol 7. Trae equipación adecuada al campo.',
        date: start,
        startTime: start,
        endTime: end,
        maxPlayers: 14,
        minPlayers: 12,
        pricePerPerson: ev.price,
        qrCode: uuidv4(),
      },
    });
  }

  console.log('âœ… Seed completado');
  console.log('   Organizador: admin@pitchup.app');
  console.log('   25 jugadores: player1@test.com ... player25@test.com');
  console.log('   9 partidos completados (2 hoy, 2 ayer, 5 semanas atrás) + 8 próximos');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());

