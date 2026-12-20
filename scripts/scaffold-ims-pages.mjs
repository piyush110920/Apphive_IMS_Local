import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve('client/src');

const ROLE_PAGES = {
  admin: [
    'Dashboard',
    'Inventory',
    'Purchase',
    'Sales',
    'AccountsFinance',
    'HRMS',
    'Reports',
    'Administration',
  ],
  sales: [
    'Dashboard',
    'Inventory',
    'Purchase',
    'Sales',
    'MyReport',
    'MyProfile',
  ],
};

const LABELS = {
  Dashboard: 'DASHBOARD',
  Inventory: 'INVENTORY',
  Purchase: 'PURCHASE',
  Sales: 'SALES',
  AccountsFinance: 'ACCOUNTS & FINANCE',
  HRMS: 'HRMS',
  Reports: 'REPORTS',
  Administration: 'ADMINISTRATION',
  MyReport: 'MY REPORT',
  MyProfile: 'MY PROFILE',
};

const manifest = { admin: [], sales: [] };

for (const [role, pages] of Object.entries(ROLE_PAGES)) {
  const dir = path.join(SRC, 'pages', role);
  fs.mkdirSync(dir, { recursive: true });

  for (const name of pages) {
    const file = `${name}Page.jsx`;
    const filePath = path.join(dir, file);
    const label = LABELS[name];

    fs.writeFileSync(
      filePath,
      `export default function ${name}Page() {\n  return (\n    <section className="p-6">\n      <h1 className="text-lg font-semibold tracking-wide">${label}</h1>\n    </section>\n  );\n}\n`,
      'utf8'
    );

    const slug = name
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .toLowerCase();

    manifest[role].push({
      key: name,
      label,
      path: `/${role}/${slug}`,
      importPath: `../pages/${role}/${file}`,
    });
  }
}

fs.mkdirSync(path.join(SRC, 'routes'), { recursive: true });
fs.writeFileSync(
  path.join(SRC, 'routes/roleManifest.js'),
  `export const ROLE_MANIFEST = ${JSON.stringify(manifest, null, 2)};\n`,
  'utf8'
);

console.log(
  `Created ${manifest.admin.length} admin pages and ${manifest.sales.length} sales desktop pages.`
);
