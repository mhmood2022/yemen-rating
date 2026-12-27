import React, { useEffect, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { toast } from 'sonner';
import {
  answerProductQuestion,
  askProductQuestion,
  fetchProductQuestions,
  ProductQuestionRecord,
} from '../../services/classifiedsAndQaService';

interface Props {
  catalogProductId?: string | null;
  listingId?: string | null;
  businessId?: string | null;
  sellerUserId?: string | null;
  canAnswer?: boolean;
}

export const ProductQuestionsSection: React.FC<Props> = ({
  catalogProductId,
  listingId,
  businessId,
  sellerUserId,
  canAnswer = false,
}) => {
  const [questions, setQuestions] = useState<ProductQuestionRecord[]>([]);
  const [questionText, setQuestionText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const load = async () => {
    const list = await fetchProductQuestions({ catalogProductId, listingId });
    setQuestions(list);
  };

  useEffect(() => {
    void load();
  }, [catalogProductId, listingId]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim()) return;
    setSubmitting(true);
    try {
      await askProductQuestion({
        catalogProductId,
        listingId,
        businessId,
        sellerUserId,
        questionText,
      });
      setQuestionText('');
      toast.success('تم إرسال سؤالك للبائع');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'تعذر إرسال السؤال');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (qId: string) => {
    const txt = (replyDrafts[qId] || '').trim();
    if (!txt) return;
    try {
      await answerProductQuestion(qId, txt);
      setReplyDrafts((prev) => ({ ...prev, [qId]: '' }));
      toast.success('تم نشر إجابتك');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'تعذر حفظ الإجابة');
    }
  };

  return (
    <section className="bg-white rounded-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] p-4 space-y-4 text-right" dir="rtl">
      <div className="flex items-center gap-2">
        <MessageSquare size={18} className="text-[#3483FA]" />
        <h3 className="text-[16px] font-semibold text-[#333333]">أسئلة وإجابات للمشترين</h3>
      </div>

      {/* نموذج اسأل البائع المطابق لـ Mercado Libre */}
      <form onSubmit={handleAsk} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={questionText}
          onChange={(e) => setQuestionText(e.target.value)}
          placeholder="اكتب سؤالك للبائع حول المواصفات، الضمان، أو التوصيل..."
          className="flex-1 h-11 px-3.5 rounded-[6px] border border-[#CCCCCC] focus:border-[#3483FA] text-[13px] text-[#333333] bg-white outline-none"
        />
        <button
          type="submit"
          disabled={submitting || !questionText.trim()}
          className="h-11 px-6 rounded-[6px] bg-[#3483FA] hover:bg-[#2968C8] disabled:opacity-50 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition"
        >
          <Send size={15} />
          <span>{submitting ? 'جارٍ الإرسال...' : 'اسأل البائع'}</span>
        </button>
      </form>

      {questions.length === 0 ? (
        <p className="text-[12px] text-[#666666]">لا توجد أسئلة سابقة على هذا الإعلان. كن أول من يسأل البائع.</p>
      ) : (
        <div className="space-y-3 pt-2 border-t border-[#F0F0F0]">
          {questions.map((q) => (
            <div key={q.id} className="space-y-1.5">
              <p className="text-[13px] font-medium text-[#333333]">{q.question_text}</p>
              {q.answer_text ? (
                <div className="pr-3 border-r-2 border-[#E6E6E6] text-[12.5px] text-[#666666]">
                  <span>{q.answer_text}</span>
                  {q.answered_at && (
                    <span className="text-[10.5px] text-[#999999] mr-2">
                      {new Date(q.answered_at).toLocaleDateString('ar-YE')}
                    </span>
                  )}
                </div>
              ) : canAnswer ? (
                <div className="flex gap-2 pr-3">
                  <input
                    value={replyDrafts[q.id] || ''}
                    onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder="اكتب ردك الرسمي للعميل..."
                    className="flex-1 h-9 px-3 rounded-[6px] border border-[#CCCCCC] text-xs bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleReply(q.id)}
                    className="h-9 px-4 rounded-[6px] bg-[#3483FA] text-white text-xs font-semibold"
                  >
                    إجابة
                  </button>
                </div>
              ) : (
                <p className="pr-3 text-[11px] text-[#999999]">بانتظار رد البائع...</p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
