import fs from 'node:fs';
export async function migrateNotifications(db){
 const sql=fs.readFileSync(new URL('./migrations/notifications.sql',import.meta.url),'utf8').replace(/^--.*$/gm,'');
 for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean))await db.run(statement);
 await db.transaction(async tx=>{
  await tx.run("INSERT IGNORE INTO push_metadata (name,value) VALUES ('baseline','pending')");
  const row=await tx.get("SELECT value FROM push_metadata WHERE name='baseline' FOR UPDATE");
  if(row.value==='ready')return;
  // Do not notify historical orders on first deployment. Individual receipts,
  // not a high-water cursor, avoid missing out-of-order concurrent commits.
  await tx.run('INSERT IGNORE INTO push_event_receipts (event_id,created_at) SELECT id,? FROM order_events',[Date.now()]);
  await tx.run("UPDATE push_metadata SET value='ready' WHERE name='baseline'");
 });
}
