import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AlertTriangle, Clock, CheckCircle2, CreditCard } from 'lucide-react';
import RenewalModal from './RenewalModal';

export default function SubscriptionBanner() {
  const { tenant } = useAuth();
  const [isRenewOpen, setIsRenewOpen] = useState(false);

  if (!tenant) return null;
  // Don't clutter legacy demo if expiry is decades away (e.g. > 365 days)
  if (tenant.status === 'active' && tenant.days_remaining > 365) return null;

  const isExpired = tenant.status === 'expired';
  const isTrial = tenant.status === 'trial';
  const isWarning = !isExpired && tenant.days_remaining <= 5;

  let bgClass = 'bg-emerald-600 text-white';
  let Icon = CheckCircle2;
  let message = `Subscription Active · ${tenant.days_remaining} day(s) remaining`;

  if (isExpired) {
    bgClass = 'bg-rose-600 text-white';
    Icon = AlertTriangle;
    message = 'Subscription Expired — POS billing is locked until you renew your monthly plan.';
  } else if (isTrial) {
    bgClass = 'bg-amber-500 text-slate-950';
    Icon = Clock;
    message = `Free Trial · ${tenant.days_remaining} day(s) remaining`;
  } else if (isWarning) {
    bgClass = 'bg-amber-500 text-slate-950';
    Icon = AlertTriangle;
    message = `Subscription expiring soon · ${tenant.days_remaining} day(s) remaining`;
  }

  return (
    <>
      <div className={`${bgClass} px-4 py-1.5 text-xs font-bold flex flex-wrap items-center justify-between gap-2`}>
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 flex-shrink-0" />
          <span>{message}</span>
        </div>

        {(isExpired || isTrial || isWarning || tenant.days_remaining <= 15) && (
          <button
            onClick={() => setIsRenewOpen(true)}
            className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Renew / Submit Payment</span>
          </button>
        )}
      </div>

      <RenewalModal isOpen={isRenewOpen} onClose={() => setIsRenewOpen(false)} />
    </>
  );
}
