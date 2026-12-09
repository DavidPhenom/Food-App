/* Shapes shared by the server's money code. Documentation the compiler checks: `npm run typecheck` fails if code uses a field that is not here. */
export type Naira = number; // whole naira, never fractions
export interface Actor { sub: string; role: string; email?: string; name?: string }
export interface Line { id: string; q: number }
export interface Member {
  uid: string; name: string; email?: string; host?: boolean;
  lines: Line[]; sub?: number; priv?: boolean; pledge?: { amt: Naira; asked: Naira | null; state: 'asked' | 'countered' | 'accepted' | 'declined' }; ready?: boolean; ts?: number;
}
export interface Pot { name: string; funds: Record<string, Naira> }
export interface Group {
  code: string; ts: number; status: 'open' | 'ordered' | 'cancelled' | 'expired';
  rest: string; host: string; split: 'equal' | 'own' | 'custom' | 'host';
  total?: Naira; members: Member[]; pot?: Pot; [k: string]: any;
}
export interface WalletTx { id: string; ts: number; type: string; amount: Naira; ref?: string; note?: string }
export interface DB { users: any[]; groups?: Group[]; orders: any[]; contracts: any[]; wallets?: Record<string, any>; ledger?: any[]; menus?: Record<string, { dishes: { id: string; price: number }[] }>; [k: string]: any }
