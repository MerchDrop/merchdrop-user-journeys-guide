import React, { useState, useEffect } from 'react';
import {
  Wallet,
  Clock,
  CheckCircle2,
  Search,
  DollarSign,
  Download,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useCurrency } from '@/context/CurrencyContext';
import { supabase } from '@/integrations/supabase/client';
import { downloadCsv, toCsv } from '@/lib/csv';

interface AdminPayoutRow {
  id: string;
  artist_id: string;
  artist_name: string;
  artist_email: string | null;
  amount: number;
  net_amount: number;
  processing_fee: number | null;
  currency: string;
  status: string;
  payment_method: string | null;
  payment_reference: string | null;
  processed_at: string | null;
  created_at: string;
}

export default function AdminPayouts() {
  const { toast } = useToast();
  const { formatPrice } = useCurrency();

  const [payouts, setPayouts] = useState<AdminPayoutRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatusTab, setSelectedStatusTab] = useState('all');

  const [selectedPayout, setSelectedPayout] = useState<AdminPayoutRow | null>(null);
  const [isProcessDialogOpen, setIsProcessDialogOpen] = useState(false);
  const [transactionRef, setTransactionRef] = useState('');

  useEffect(() => {
    fetchPayouts();
  }, []);

  const fetchPayouts = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase.rpc('get_admin_payouts');
      if (error) throw error;
      setPayouts((data as unknown as AdminPayoutRow[]) ?? []);
    } catch (e) {
      console.error('Error fetching payouts:', e);
      toast({
        title: 'Failed to load payouts',
        description: e instanceof Error ? e.message : 'Please try again.',
        variant: 'destructive',
      });
      setPayouts([]);
    } finally {
      setLoading(false);
    }
  };

  const handleProcessPayout = async (status: 'completed' | 'failed') => {
    if (!selectedPayout) return;
    setProcessing(true);
    try {
      const ref = transactionRef.trim() || (status === 'completed' ? `PAY-${Date.now().toString().slice(-6)}` : undefined);
      const { data, error } = await supabase.rpc('process_artist_payout', {
        p_payout_id: selectedPayout.id,
        p_status: status,
        p_reference: ref,
      });
      if (error) throw error;

      const updated = data as unknown as {
        artist_email?: string | null;
        artist_name?: string | null;
        amount?: number;
        net_amount?: number;
        payment_reference?: string | null;
      };

      if (updated?.artist_email) {
        await supabase.functions.invoke('send-admin-notification', {
          body: {
            type: 'payout_status',
            email: updated.artist_email,
            artistName: updated.artist_name || selectedPayout.artist_name,
            amount: updated.amount ?? selectedPayout.amount,
            netAmount: updated.net_amount ?? selectedPayout.net_amount,
            status,
            reference: updated.payment_reference,
          },
        });
      }

      await fetchPayouts();
      setIsProcessDialogOpen(false);
      setSelectedPayout(null);
      setTransactionRef('');
      toast({
        title: status === 'completed' ? 'Payout Released Successfully' : 'Payout Marked Failed',
        description: `Payout #${selectedPayout.id.slice(0, 8)} marked as ${status}.`,
      });
    } catch (err) {
      toast({
        title: 'Could not process payout',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setProcessing(false);
    }
  };

  const filteredPayouts = payouts.filter((p) => {
    const matchesStatus = selectedStatusTab === 'all' || p.status === selectedStatusTab;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      (p.artist_name ?? '').toLowerCase().includes(q) ||
      (p.artist_email ?? '').toLowerCase().includes(q) ||
      (p.payment_method ?? '').toLowerCase().includes(q) ||
      (p.payment_reference ?? '').toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const totalPaid = payouts
    .filter((p) => p.status === 'completed')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const totalPending = payouts
    .filter((p) => p.status === 'pending' || p.status === 'processing')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const exportCsv = () => {
    downloadCsv(
      `merchdrop-payouts-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(
        ['ID', 'Artist', 'Email', 'Method', 'Gross Amount', 'Fee', 'Net Amount', 'Status', 'Reference', 'Requested'],
        filteredPayouts.map((p) => [
          p.id,
          p.artist_name,
          p.artist_email ?? '',
          p.payment_method ?? '',
          Number(p.amount),
          Number(p.processing_fee ?? 0),
          Number(p.net_amount),
          p.status,
          p.payment_reference ?? '',
          p.created_at.slice(0, 10),
        ]),
      ),
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Wallet className="h-8 w-8 text-primary" />
            Payouts & Financial Earnings
          </h1>
          <p className="text-muted-foreground mt-1">
            Review artist withdrawal requests and release or fail payouts.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="h-4 w-4 mr-2" /> Export Payout Report
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Payouts Released</p>
              <h3 className="text-2xl font-bold mt-2 text-foreground">{formatPrice(totalPaid)}</h3>
            </div>
            <div className="p-3 bg-green-500/10 rounded-xl text-green-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Pending Payout Requests</p>
              <h3 className="text-2xl font-bold mt-2 text-amber-600">{formatPrice(totalPending)}</h3>
            </div>
            <div className="p-3 bg-amber-500/10 rounded-xl text-amber-600">
              <Clock className="h-6 w-6" />
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Pending Count</p>
              <h3 className="text-2xl font-bold mt-2">{payouts.filter((p) => p.status === 'pending').length} Requests</h3>
            </div>
            <div className="p-3 bg-primary/10 rounded-xl text-primary">
              <Wallet className="h-6 w-6" />
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Payout Volume</p>
              <h3 className="text-2xl font-bold mt-2">{formatPrice(totalPaid + totalPending)}</h3>
            </div>
            <div className="p-3 bg-blue-500/10 rounded-xl text-blue-600">
              <DollarSign className="h-6 w-6" />
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle>Payout Withdrawal Requests</CardTitle>
              <CardDescription>
                Filter payouts by status and process artist payouts.
              </CardDescription>
            </div>

            <div className="flex items-center gap-3">
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search artist, email, or ref..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 text-sm"
                />
              </div>

              <Tabs value={selectedStatusTab} onValueChange={setSelectedStatusTab} className="w-auto">
                <TabsList>
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="pending">Pending</TabsTrigger>
                  <TabsTrigger value="completed">Completed</TabsTrigger>
                  <TabsTrigger value="failed">Failed</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b bg-muted/40 text-xs font-semibold uppercase text-muted-foreground">
                  <th className="py-3 px-4">Payout ID</th>
                  <th className="py-3 px-4">Artist</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Net Payout</th>
                  <th className="py-3 px-4">Requested Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="text-center py-8 text-muted-foreground">
                      Loading payouts…
                    </td>
                  </tr>
                ) : filteredPayouts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-8 text-muted-foreground">
                      No payout requests found matching criteria.
                    </td>
                  </tr>
                ) : (
                  filteredPayouts.map((payout) => (
                    <tr key={payout.id} className="hover:bg-muted/10 transition-colors">
                      <td className="py-4 px-4 font-mono font-bold text-primary">
                        #{payout.id.slice(0, 8)}
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-medium text-foreground">{payout.artist_name}</p>
                        {payout.artist_email && (
                          <p className="text-xs text-muted-foreground">{payout.artist_email}</p>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        <span className="capitalize">
                          {(payout.payment_method ?? 'bank_transfer').replace(/_/g, ' ')}
                        </span>
                        {payout.payment_reference && (
                          <p className="text-xs text-muted-foreground font-mono">{payout.payment_reference}</p>
                        )}
                      </td>
                      <td className="py-4 px-4 font-bold text-foreground">
                        {formatPrice(Number(payout.amount))}
                      </td>
                      <td className="py-4 px-4 text-muted-foreground">
                        {formatPrice(Number(payout.net_amount))}
                      </td>
                      <td className="py-4 px-4 text-xs text-muted-foreground">
                        {new Date(payout.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-4 px-4">
                        <Badge
                          variant={
                            payout.status === 'completed'
                              ? 'default'
                              : payout.status === 'failed'
                              ? 'destructive'
                              : 'outline'
                          }
                          className={payout.status === 'completed' ? 'bg-green-600' : ''}
                        >
                          {payout.status}
                        </Badge>
                      </td>
                      <td className="py-4 px-4 text-right">
                        <Button
                          size="sm"
                          variant={payout.status === 'pending' ? 'default' : 'outline'}
                          onClick={() => {
                            setSelectedPayout(payout);
                            setTransactionRef(payout.payment_reference ?? '');
                            setIsProcessDialogOpen(true);
                          }}
                        >
                          {payout.status === 'pending' ? 'Process Payout' : 'View Details'}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isProcessDialogOpen} onOpenChange={setIsProcessDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Process Artist Payout</DialogTitle>
            <DialogDescription>
              Confirm payout details before releasing funds to the artist.
            </DialogDescription>
          </DialogHeader>

          {selectedPayout && (
            <div className="space-y-4 py-4 px-6 overflow-y-auto flex-1 min-h-0 custom-scrollbar">
              <div className="p-4 bg-muted/40 rounded-lg space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Artist:</span>
                  <span className="font-bold">{selectedPayout.artist_name}</span>
                </div>
                {selectedPayout.artist_email && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Email:</span>
                    <span className="font-medium">{selectedPayout.artist_email}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Method:</span>
                  <span className="font-medium capitalize">
                    {(selectedPayout.payment_method ?? 'bank_transfer').replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Gross Amount:</span>
                  <span>{formatPrice(Number(selectedPayout.amount))}</span>
                </div>
                <div className="flex justify-between pt-2 border-t text-base font-bold">
                  <span>Net Payout:</span>
                  <span className="text-primary">{formatPrice(Number(selectedPayout.net_amount))}</span>
                </div>
              </div>

              {selectedPayout.status === 'pending' && (
                <div>
                  <Label htmlFor="txRef">Transaction Reference / Receipt ID</Label>
                  <Input
                    id="txRef"
                    placeholder="e.g. PSTK_PAY_9812409"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          <DialogFooter className="px-6 py-4 flex-col sm:flex-row gap-2">
            {selectedPayout?.status === 'pending' ? (
              <>
                <Button
                  variant="outline"
                  className="text-red-600 hover:text-red-700"
                  disabled={processing}
                  onClick={() => handleProcessPayout('failed')}
                >
                  Mark Failed
                </Button>
                <Button
                  className="bg-green-600 hover:bg-green-700"
                  disabled={processing}
                  onClick={() => handleProcessPayout('completed')}
                >
                  <CheckCircle2 className="h-4 w-4 mr-2" /> {processing ? 'Saving…' : 'Release Payout'}
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => setIsProcessDialogOpen(false)}>
                Close
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
