import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine, ResponsiveContainer } from 'recharts';
import { formatDate } from '@/lib/utils';

const money = (value: number | null) => value == null ? 'Ilimitado' : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 });

/** Gráfico de opções (recharts) — carregado sob demanda, fora do painel principal. */
export default function OptionsGrafico({ chartData, curves }: { chartData: Record<string, any>[]; curves: { date: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%"><LineChart data={chartData}><CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.08)" /><XAxis dataKey="spot" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} tickFormatter={v => `R$${Number(v).toLocaleString('pt-BR', { notation: 'compact' })}`} /><Tooltip formatter={(v: number) => money(v)} labelFormatter={v => `Spot: ${money(Number(v))}`} /><Legend /><ReferenceLine y={0} stroke="#94a3b8" />{curves.map((curve, i) => <Line key={curve.date} type="monotone" dataKey={curve.date} name={formatDate(curve.date)} stroke={['#22c55e', '#38bdf8', '#f59e0b'][i]} dot={false} strokeWidth={2} />)}</LineChart></ResponsiveContainer>
  );
}
