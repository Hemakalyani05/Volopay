import jwt from 'jsonwebtoken';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { pool } from '../db.js';
import { calculateTotals, publicToken, quoteNumber } from '../services/quotation.js';

function getUserId(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) throw new Error('Add your QuoteFlow access token as an Authorization: Bearer header.');
  try { return jwt.verify(header.slice(7), process.env.JWT_SECRET).id; }
  catch { throw new Error('Your QuoteFlow access token is invalid or expired. Sign in again and update the MCP connection.'); }
}

function createServer(userId) {
  const server = new McpServer({ name: 'quoteflow', version: '1.0.0' });
  server.registerTool('list_clients', { title: 'List clients', description: 'List the authenticated user’s clients in QuoteFlow.', inputSchema: {} }, async () => {
    const [rows] = await pool.execute('SELECT id,name,company,email,phone FROM clients WHERE user_id=? ORDER BY name LIMIT 100', [userId]);
    return { content: [{ type: 'text', text: JSON.stringify(rows) }] };
  });
  server.registerTool('create_client', { title: 'Create client', description: 'Create a client record in QuoteFlow.', inputSchema: { name: z.string().min(1), company: z.string().optional(), email: z.string().email().optional(), phone: z.string().optional(), address: z.string().optional() } }, async ({name,company,email,phone,address}) => {
    const [r] = await pool.execute('INSERT INTO clients(user_id,name,company,email,phone,address) VALUES(?,?,?,?,?,?)', [userId,name,company||null,email||null,phone||null,address||null]);
    return { content: [{ type: 'text', text: JSON.stringify({ success: true, client_id: r.insertId, name }) }] };
  });
  server.registerTool('create_quotation', { title: 'Create quotation', description: 'Create and save a quotation for an existing client. First use list_clients to obtain the client_id. Provide at least one item.', inputSchema: { client_id: z.number().int().positive(), title: z.string().min(1), issue_date: z.string().describe('YYYY-MM-DD'), valid_until: z.string().describe('YYYY-MM-DD'), items: z.array(z.object({ description: z.string().min(1), quantity: z.number().positive(), unit_price: z.number().nonnegative() })).min(1), discount_type: z.enum(['percent','fixed']).optional(), discount_value: z.number().nonnegative().optional(), tax_rate: z.number().min(0).max(100).optional(), notes: z.string().optional(), terms: z.string().optional() } }, async (args) => {
    const [client] = await pool.execute('SELECT id FROM clients WHERE id=? AND user_id=?', [args.client_id,userId]);
    if (!client.length) throw new Error('Client not found in your account. Use list_clients or create_client first.');
    if (new Date(args.valid_until) < new Date(args.issue_date)) throw new Error('valid_until must not be before issue_date.');
    const totals = calculateTotals(args.items,args.discount_type||'percent',args.discount_value||0,args.tax_rate||0);
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [r] = await conn.execute('INSERT INTO quotations(user_id,client_id,quote_number,title,issue_date,valid_until,status,subtotal,discount_type,discount_value,tax_rate,tax_amount,total,notes,terms,public_token) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [userId,args.client_id,quoteNumber(),args.title,args.issue_date,args.valid_until,'draft',totals.subtotal,totals.discount_type,totals.discount_value,totals.tax_rate,totals.tax_amount,totals.total,args.notes||null,args.terms||null,publicToken()]);
      for (const item of totals.items) await conn.execute('INSERT INTO quotation_items(quotation_id,description,quantity,unit_price,amount) VALUES(?,?,?,?,?)',[r.insertId,item.description,item.quantity,item.unit_price,item.amount]);
      await conn.commit();
      const [saved] = await pool.execute('SELECT id,quote_number,title,status,total,public_token FROM quotations WHERE id=?',[r.insertId]);
      return { content: [{ type: 'text', text: JSON.stringify({ success:true, quotation:saved[0], share_url:`${process.env.PUBLIC_APP_URL||''}/public/${saved[0].public_token}` }) }] };
    } catch(e) { await conn.rollback(); throw e; } finally { conn.release(); }
  });
  server.registerTool('list_quotations', { title: 'List quotations', description: 'Search and list quotations in the authenticated QuoteFlow account.', inputSchema: { status: z.enum(['draft','sent','accepted','rejected','expired']).optional(), search: z.string().optional() } }, async ({status,search}) => {
    let sql='SELECT q.id,q.quote_number,q.title,q.status,q.total,q.valid_until,c.name client_name FROM quotations q JOIN clients c ON c.id=q.client_id WHERE q.user_id=?';const params=[userId];if(status){sql+=' AND q.status=?';params.push(status);}if(search){sql+=' AND (q.title LIKE ? OR q.quote_number LIKE ? OR c.name LIKE ?)';params.push(`%${search}%`,`%${search}%`,`%${search}%`);}sql+=' ORDER BY q.created_at DESC LIMIT 100';const [rows]=await pool.execute(sql,params);return {content:[{type:'text',text:JSON.stringify(rows)}]};
  });
  server.registerTool('update_quotation_status', { title: 'Update quotation status', description: 'Change a quotation status to draft, sent, accepted, rejected or expired.', inputSchema: { quotation_id: z.number().int().positive(), status: z.enum(['draft','sent','accepted','rejected','expired']) } }, async ({quotation_id,status}) => {
    const [r]=await pool.execute('UPDATE quotations SET status=? WHERE id=? AND user_id=?',[status,quotation_id,userId]);if(!r.affectedRows)throw new Error('Quotation not found in your account.');return {content:[{type:'text',text:JSON.stringify({success:true,quotation_id,status})}]};
  });
  return server;
}

export async function handleMcp(req,res) {
  let userId;
  try { userId=getUserId(req); } catch(e) { return res.status(401).json({error:e.message}); }
  const server=createServer(userId);
  const transport=new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close',()=>{transport.close();server.close();});
  await server.connect(transport);
  await transport.handleRequest(req,res,req.body);
}
