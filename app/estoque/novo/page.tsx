'use client';
// app/estoque/novo/page.tsx
import { useRouter } from 'next/navigation';
import { toast } from '@/lib/operational-toast';
import { StockProductForm, type StockFormValues } from '@/components/stock/StockProductForm';
import { useAppStore } from '@/store/useAppStore';
import type { StockProduct } from '@/types';

export default function NewStockProductPage() {
  const router = useRouter(); const add = useAppStore(s => s.addStockProduct);
  const save = async (values: StockFormValues) => {
    const now = new Date().toISOString();
    const product: StockProduct = { ...values, id: `stock-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, active: true, created_at: now, updated_at: now };
    await add(product); toast.success('Produto adicionado ao estoque.'); router.replace('/estoque');
  };
  return <StockProductForm back="/estoque" onSave={save}/>;
}
