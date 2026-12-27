export class ErroreApp extends Error {
  constructor(public stato: number, messaggio: string) { super(messaggio); }
}
export const nonTrovato = (cosa: string) => new ErroreApp(404, `${cosa} non trovato`);
