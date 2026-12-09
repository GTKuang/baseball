/* Dice Skipper — MLB edition league settings (read by season.js as window.YQ_LEAGUE) */
window.YQ_LEAGUE = {
  teams: 12, week: 5, days: 132, series: 3, m0: 4, months: 6,
  cap0: 900, roster: { maxF: 99, maxP: 99, maxT: 26, minF: 13, minP: 9, tgtF: 13, tgtP: 13 },   // 26-man roster limit; at least 13 position players and 9 pitchers; CPU aims for 13 + 13
  rot: 5, intl: true, deadline: 8, noCheer: true, organ: true, endDraft: false, rookies: [24, 16],
  aid: [200, 150, 100], poNoGhost: true, poNeed: [2, 3, 4],
  lgN: ['American League', 'National League'],
  pc: { div: 7, lg: 4, il: 3 },
  oldSal: true,   // 薪資維持舊規則（個人最高 $20M、加薪不看年齡），之後再調
  capStep: 100,   // payroll cap +$10M per year
  pay: { home: 15, away: 9, supp: 3, suppB: 8 }, revF: 0.87, cpuSafe: 2, share: 0.35, offPen0: 20,   // base gate per game ($2.1M home / $1.5M road) so mid-table clubs don't go broke   // series vs each opponent: same division / same league / other league
  names: ['Boston Minutemen', 'Baltimore Clippers', 'Tampa Tarpons', 'Seattle Lumberjacks', 'Houston Wildcatters', 'Oakland Sea Lions',
    'Philadelphia Liberty', 'Atlanta Firebirds', 'Miami Flamingos', 'Denver Summit', 'Phoenix Scorpions', 'San Diego Surf'],
  divs: [{ n: 'AL East', lg: 0, teams: [0, 1, 2] }, { n: 'AL West', lg: 0, teams: [3, 4, 5] },
    { n: 'NL East', lg: 1, teams: [6, 7, 8] }, { n: 'NL West', lg: 1, teams: [9, 10, 11] }],
  // retired MLB greats as coaches: [name, kind, specialty, tier, note]
  coaches: [
    ['David Ortiz', 'bat', 'pw', 3, '541 home runs, Big Papi'], ['Jim Thome', 'bat', 'pw', 3, '612 home runs'], ['Albert Pujols', 'bat', 'pw', 2, '703 home runs'], ['Ryan Howard', 'bat', 'pw', 1, 'Two-time NL home run champ'],
    ['Ichiro Suzuki', 'bat', 'sk', 3, '3,089 MLB hits'], ['Wade Boggs', 'bat', 'sk', 3, 'Five batting titles'], ['Edgar Martinez', 'bat', 'sk', 2, 'Two batting titles'], ['Michael Young', 'bat', 'sk', 1, 'Steady contact hitter'],
    ['Ozzie Smith', 'fld', 'rng', 3, 'The Wizard, 13 Gold Gloves'], ['Yadier Molina', 'fld', 'rng', 3, 'Nine Gold Gloves behind the plate'], ['Andruw Jones', 'fld', 'rng', 2, '10 Gold Gloves in center'], ['Adam Jones', 'fld', 'rng', 1, 'Four Gold Gloves'],
    ['Tim Raines', 'run', 'sp', 3, '808 stolen bases'], ['Kenny Lofton', 'run', 'sp', 2, '622 stolen bases'], ['Juan Pierre', 'run', 'sp', 2, '614 stolen bases'], ['Vince Coleman', 'run', 'sp', 1, '752 stolen bases'],
    ['Greg Maddux', 'pit', 'ctl', 3, 'The Professor, 355 wins'], ['Mariano Rivera', 'pit', 'ctl', 3, '652 saves'], ['Mark Buehrle', 'pit', 'ctl', 2, 'Pinpoint lefty'], ['Kyle Lohse', 'pit', 'ctl', 1, 'Command over power'],
    ['Randy Johnson', 'pit', 'vel', 3, 'The Big Unit, 4,875 strikeouts'], ['Pedro Martinez', 'pit', 'vel', 3, 'Three Cy Young Awards'], ['Billy Wagner', 'pit', 'vel', 2, '422 saves, high heat'], ['Joel Zumaya', 'pit', 'vel', 1, 'Triple-digit setup man'],
    ['CC Sabathia', 'con', 'ssta', 3, 'Workhorse, 3,577 innings'], ['Bartolo Colón', 'con', 'ssta', 2, 'Pitched until age 45'], ['Jamie Moyer', 'con', 'ssta', 1, 'Pitched until age 49']
  ],
  // name pool for international signings and draft rookies
  names2: [
    ['Jake', 'Tyler', 'Ryan', 'Cole', 'Mason', 'Logan', 'Carson', 'Luke', 'Owen', 'Caleb', 'Austin', 'Brady', 'Nolan', 'Garrett', 'Hunter', 'Chase', 'Wyatt', 'Bryce', 'Trevor', 'Drew',
      'Jalen', 'Marcus', 'Isaiah', 'Devin', 'Andre', 'Luis', 'Carlos', 'José', 'Miguel', 'Rafael', 'Diego', 'Javier', 'Ángel', 'Yohan', 'Wilmer', 'Eduardo', 'Kenta', 'Shota', 'Min-jun', 'Ji-ho'],
    ['Miller', 'Johnson', 'Walker', 'Carter', 'Hayes', 'Brooks', 'Bennett', 'Foster', 'Reed', 'Sullivan', 'Hughes', 'Price', 'Coleman', 'Ward', 'Fisher', 'Morgan', 'Graham', 'Porter', 'Lawson', 'Bishop',
      'Martínez', 'Rodríguez', 'Hernández', 'Pérez', 'Castillo', 'Ramos', 'Vargas', 'Mendoza', 'Ortega', 'Delgado', 'Santana', 'Guerrero', 'Rosario', 'Tanaka', 'Nakamura', 'Sato', 'Kim', 'Park', 'Lee', 'Choi']
  ]
};
// money: game units of $100K → "$12.5M"
window.$M = function (v) { v = Math.round(v); var a = Math.abs(v) / 10; return (v < 0 ? '-' : '') + '$' + (a % 1 ? a.toFixed(1) : a) + 'M'; };
