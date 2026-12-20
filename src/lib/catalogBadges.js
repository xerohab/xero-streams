export const EDITORIAL_BADGES = ["New Season","Early Access","Xero Exclusive","Quality Upgraded","Complete Series","Trending","Staff Pick"];
export const getEditorialBadges = (record) => Array.isArray(record?.editorial_badges) ? EDITORIAL_BADGES.filter(label => record.editorial_badges.includes(label)) : [];
