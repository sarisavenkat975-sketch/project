const buildCandidateAvatar = (name, background, accent) => {
    const initials = name
        .split(' ')
        .map((segment) => segment[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
            <defs>
                <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="${background}" />
                    <stop offset="100%" stop-color="${accent}" />
                </linearGradient>
            </defs>
            <rect width="240" height="240" rx="40" fill="url(#bg)" />
            <circle cx="120" cy="88" r="40" fill="rgba(255,255,255,0.18)" />
            <path d="M50 210c10-38 40-58 70-58s60 20 70 58" fill="rgba(255,255,255,0.18)" />
            <text x="120" y="128" text-anchor="middle" font-size="44" font-family="Inter, Arial, sans-serif" font-weight="700" fill="#ffffff">
                ${initials}
            </text>
        </svg>
    `.trim();

    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

export const INITIAL_CANDIDATES = [
    {
        id: 'c1',
        name: 'Sarah Jenkins',
        party: 'Progressive Alliance',
        votes: 0,
        image: buildCandidateAvatar('Sarah Jenkins', '#4f46e5', '#7c3aed'),
    },
    {
        id: 'c2',
        name: 'Marcus Thorne',
        party: 'Liberty Guard',
        votes: 0,
        image: buildCandidateAvatar('Marcus Thorne', '#0f766e', '#10b981'),
    },
    {
        id: 'c3',
        name: 'Elena Rodriguez',
        party: 'Green Future',
        votes: 0,
        image: buildCandidateAvatar('Elena Rodriguez', '#b45309', '#f59e0b'),
    },
    {
        id: 'c4',
        name: 'David Wu',
        party: 'Unity Party',
        votes: 0,
        image: buildCandidateAvatar('David Wu', '#be185d', '#ec4899'),
    },
];
export const SYSTEM_INFO = {
    title: "Smart Voting System",
    version: "v2.1.0-Secure",
    institution: "Baba Institute of Technology and Sciences",
    team: [
        "Kondana Dharani",
        "Sarisa Venkat",
        "Pilli Keerthi AdiLakshmi",
        "Korra Sankar"
    ],
    guide: "Ms. K. Srinija, M. TECH"
};
