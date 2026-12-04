import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Package, Truck, Clock, CheckCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { useCurrency } from '@/context/CurrencyContext';
import { supabase } from '@/integrations/supabase/client';
import { OrderDetailsDialog } from '@/components/artist/OrderDetailsDialog';
import { orderStatusLabel } from '@/lib/orderStatus';

const statusColumns = [
  {
    id: 'paid',
    statuses: ['payment_received'],
    title: 'Payment Received',
    icon: Clock,
    color: 'text-yellow-500',
    bgColor: 'bg-yellow-50 dark:bg-yellow-900/20'
  },
  {
    id: 'production',
    statuses: ['processing', 'ready_for_pickup'],
    title: 'Processing / Ready',
    icon: Package,
    color: 'text-blue-500',
    bgColor: 'bg-blue-50 dark:bg-blue-900/20'
  },
  {
    id: 'transit',
    statuses: ['assigned_to_carrier', 'picked_up', 'on_the_way'],
    title: 'In Transit',
    icon: Truck,
    color: 'text-purple-500',
    bgColor: 'bg-purple-50 dark:bg-purple-900/20'
  },
  {
    id: 'delivered',
    statuses: ['delivered', 'completed'],
    title: 'Delivered',
    icon: CheckCircle,
    color: 'text-green-500',
    bgColor: 'bg-green-50 dark:bg-green-900/20'
  }
];

const OrderCard = ({ order, onView }: { order: any; onView: (o: any) => void }) => {
  const { formatPrice } = useCurrency();

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      whileHover={{ scale: 1.02 }}
    >
      <Card className="mb-3">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Avatar className="h-8 w-8">
                <AvatarImage src={order.avatar} alt={order.customer} />
                <AvatarFallback>
                  {order.customer.split(' ').map((n: string) => n[0]).join('').slice(0, 2) || 'C'}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="font-medium text-sm">{order.customer}</p>
                <p className="text-xs text-muted-foreground">{order.order_number}</p>
              </div>
            </div>
            <Badge variant="secondary">{formatPrice(order.total_amount)}</Badge>
          </div>

          <div className="space-y-1 mb-2">
            {order.items.map((item: string, index: number) => (
              <p key={index} className="text-xs text-muted-foreground">
                {item}
              </p>
            ))}
          </div>

          <div className="mb-3">
            <Badge variant="outline" className="text-[11px]">{orderStatusLabel(order.status)}</Badge>
          </div>

          <div className="flex justify-between items-center text-xs text-muted-foreground">
            <span>{order.date}</span>
            <Button size="sm" variant="outline" className="h-6 text-xs px-2" onClick={() => onView(order)}>
              View
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
};

const FulfillmentBoard = () => {
  const [liveOrders, setLiveOrders] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    try {
      const { data } = await supabase
        .from('orders')
        .select('*, order_items(quantity, products(title))')
        .order('created_at', { ascending: false });
      if (data) {
        setLiveOrders(data.map((o) => {
          const addr = (o.shipping_address ?? {}) as Record<string, string>;
          const customer = addr.firstName ? `${addr.firstName} ${addr.lastName || ''}`.trim() : o.customer_email || 'Customer';
          const items = (o.order_items ?? []).map((i: { quantity: number; products: { title: string } | null }) =>
            `${i.products?.title ?? 'Item'}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`);
          const quantity = (o.order_items ?? []).reduce((s: number, i: { quantity: number }) => s + i.quantity, 0);
          return {
            ...o,
            customer,
            customer_name: customer,
            customer_email: o.customer_email || addr.email || '',
            product_title: items.join(', ') || 'Item',
            quantity,
            items,
            date: o.created_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
            avatar: '/placeholder.svg',
          };
        }));
      }
    } catch (e) {
      console.error('Error fetching fulfillment orders:', e);
    }
  };

  const getOrdersByStatuses = (statuses: string[]) =>
    liveOrders.filter((order) => statuses.includes(order.status));

  const handleView = (order: any) => {
    setSelectedOrder(order);
    setDetailsOpen(true);
  };

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-semibold mb-2">Order Fulfillment</h2>
        <p className="text-muted-foreground">Manage order processing and shipping</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statusColumns.map((column) => {
          const Icon = column.icon;
          const orders = getOrdersByStatuses(column.statuses);

          return (
            <Card key={column.id} className={column.bgColor}>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Icon className={`h-4 w-4 ${column.color}`} />
                  {column.title}
                  <Badge variant="secondary" className="ml-auto">
                    {orders.length}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {orders.map((order) => (
                    <OrderCard key={order.id} order={order} onView={handleView} />
                  ))}
                  {orders.length === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      No orders in this stage
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <OrderDetailsDialog
        order={selectedOrder}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />
    </div>
  );
};

export default FulfillmentBoard;
