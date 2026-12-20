import React from 'react';
import type { VehicleDocumentRow } from '../../../api';
import type { Vehicle } from '../../../types';
import { currentDocument, docState, DOC_TYPE_LABEL, REMIND_DAYS, REQUIRED_DOCS } from '../../../vehicleDocuments';

export const PapersSummary: React.FC<{ fleet: Vehicle[]; docs: VehicleDocumentRow[]; blocked: number }> = ({ fleet, docs, blocked }) => {
  const due = fleet
    .flatMap((v) => REQUIRED_DOCS.map((t) => ({ v, t, doc: currentDocument(docs, v.id, t) })))
    .filter((x) => x.doc && x.doc.daysLeft <= REMIND_DAYS)
    .sort((a, b) => a.doc!.daysLeft - b.doc!.daysLeft);
  return (
    <>
      <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-4 text-[13px]">
        {REQUIRED_DOCS.map((t) => {
          const ok = fleet.filter((v) => (currentDocument(docs, v.id, t)?.daysLeft ?? -1) >= 0).length;
          return (
            <div key={t}>
              <div className="flex justify-between gap-4"><dt className="text-stone-700">{DOC_TYPE_LABEL[t]}</dt><dd className="tabular-nums text-stone-900">{ok}/{fleet.length} xe còn hạn</dd></div>
              <div className="mt-2 h-1.5 rounded-full bg-stone-200 overflow-hidden" aria-hidden="true"><div className="h-full rounded-full bg-brand-600" style={{ width: `${fleet.length ? (ok / fleet.length) * 100 : 0}%` }} /></div>
            </div>
          );
        })}
      </dl>
      {due.length > 0 ? (
        <>
          <h3 className="mt-5 text-[13px] font-medium text-stone-900">Hết hạn trong {REMIND_DAYS} ngày ({due.length})</h3>
          <ul className="mt-1 grid sm:grid-cols-2 gap-x-8 text-[13px]">
            {due.slice(0, 6).map(({ v, t, doc }) => (
              <li key={`${v.id}-${t}`} className="py-1 flex items-center justify-between gap-4">
                <span className="text-stone-600 min-w-0 flex items-center gap-2"><span className="cr-plate cr-plate--sm">{v.licensePlate}</span>{DOC_TYPE_LABEL[t]}</span>
                <span className={`shrink-0 font-medium ${doc!.daysLeft <= 0 ? 'text-red-700' : 'text-amber-800'}`}>{docState(doc, t).text}</span>
              </li>
            ))}
          </ul>
        </>
      ) : <p className="mt-4 text-[13px] text-stone-600">{blocked > 0 ? `${blocked} xe đang không nhận khách được vì thiếu hoặc hết hạn giấy tờ.` : 'Không có giấy tờ nào sắp hết hạn.'}</p>}
    </>
  );
};
