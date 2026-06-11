import { useState, useEffect, useRef, useCallback } from "react";
import { 
  useGetSettings, 
  getGetSettingsQueryKey, 
  useUpdateSettings, 
  useListRecipients, 
  getListRecipientsQueryKey, 
  useCreateRecipient, 
  useUpdateRecipient, 
  useDeleteRecipient, 
  useListKeywords, 
  getListKeywordsQueryKey 
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { Plus, Trash2, Moon, Sun, Clock, Users, Hash, Loader2 } from "lucide-react";

export default function Home() {
  const queryClient = useQueryClient();
  
  const { data: settings, isLoading: isSettingsLoading } = useGetSettings({ 
    query: { queryKey: getGetSettingsQueryKey() } 
  });
  const { data: keywords = [], isLoading: isKeywordsLoading } = useListKeywords({ 
    query: { queryKey: getListKeywordsQueryKey() } 
  });
  const { data: recipients = [], isLoading: isRecipientsLoading } = useListRecipients({ 
    query: { queryKey: getListRecipientsQueryKey() } 
  });

  const updateSettings = useUpdateSettings();
  const createRecipient = useCreateRecipient();
  const updateRecipient = useUpdateRecipient();
  const deleteRecipient = useDeleteRecipient();

  // Local state for the form
  const [isActive, setIsActive] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [sendHour, setSendHour] = useState(8);
  const [sendMinute, setSendMinute] = useState(0);

  // Recipient form state
  const [newRecipientName, setNewRecipientName] = useState("");
  const [newRecipientChatId, setNewRecipientChatId] = useState("");

  const initialized = useRef(false);

  useEffect(() => {
    if (settings && !initialized.current) {
      setIsActive(settings.isActive);
      setKeyword(settings.keyword);
      setSendHour(settings.sendHour);
      setSendMinute(settings.sendMinute);
      initialized.current = true;
    }
  }, [settings]);

  const handleSave = () => {
    updateSettings.mutate(
      { 
        data: { 
          isActive, 
          keyword: keyword || "아침 인사", 
          sendHour, 
          sendMinute,
          timezone: settings?.timezone || "Asia/Seoul"
        } 
      },
      {
        onSuccess: (newSettings) => {
          queryClient.setQueryData(getGetSettingsQueryKey(), newSettings);
          toast({
            title: "저장 완료",
            description: "자동발송 설정이 저장되었습니다.",
          });
        },
        onError: () => {
          toast({
            title: "오류",
            description: "설정 저장 중 오류가 발생했습니다.",
            variant: "destructive"
          });
        }
      }
    );
  };

  const handleToggleActive = (checked: boolean) => {
    setIsActive(checked);
    // Auto save on toggle
    updateSettings.mutate(
      { 
        data: { 
          isActive: checked, 
          keyword: keyword || "아침 인사", 
          sendHour, 
          sendMinute,
          timezone: settings?.timezone || "Asia/Seoul"
        } 
      },
      {
        onSuccess: (newSettings) => {
          queryClient.setQueryData(getGetSettingsQueryKey(), newSettings);
          toast({
            title: checked ? "자동발송 활성화" : "자동발송 비활성화",
            description: checked ? "매일 정해진 시간에 발송됩니다." : "발송이 일시 중지됩니다.",
          });
        }
      }
    );
  };

  const handleAddRecipient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRecipientName.trim() || !newRecipientChatId.trim()) return;

    createRecipient.mutate(
      { 
        data: { 
          name: newRecipientName, 
          telegramChatId: newRecipientChatId, 
          isActive: true 
        } 
      },
      {
        onSuccess: (newRecipient) => {
          queryClient.setQueryData(getListRecipientsQueryKey(), (old: any) => {
            if (Array.isArray(old)) {
              return [...old, newRecipient];
            }
            return [newRecipient];
          });
          setNewRecipientName("");
          setNewRecipientChatId("");
          toast({
            title: "수신자 추가됨",
            description: `${newRecipientName}님이 추가되었습니다.`,
          });
        }
      }
    );
  };

  const handleToggleRecipient = (id: number, currentActive: boolean) => {
    const recipient = recipients.find(r => r.id === id);
    if (!recipient) return;
    
    updateRecipient.mutate(
      { 
        id, 
        data: { 
          name: recipient.name,
          telegramChatId: recipient.telegramChatId,
          isActive: !currentActive 
        } 
      },
      {
        onSuccess: (updated) => {
          queryClient.setQueryData(getListRecipientsQueryKey(), (old: any) => {
            if (Array.isArray(old)) {
              return old.map(r => r.id === id ? updated : r);
            }
            return old;
          });
        }
      }
    );
  };

  const handleDeleteRecipient = (id: number) => {
    deleteRecipient.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.setQueryData(getListRecipientsQueryKey(), (old: any) => {
            if (Array.isArray(old)) {
              return old.filter(r => r.id !== id);
            }
            return old;
          });
          toast({
            title: "삭제 완료",
            description: "수신자가 삭제되었습니다.",
          });
        }
      }
    );
  };

  const isLoading = isSettingsLoading || isKeywordsLoading || isRecipientsLoading;

  return (
    <div className="min-h-[100dvh] bg-background w-full flex justify-center pb-24">
      <div className="w-full max-w-[430px] bg-background flex flex-col shadow-sm">
        
        {/* Header */}
        <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-md border-b border-border/40 px-6 py-5 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-medium text-foreground tracking-tight">모닝 루틴</h1>
            <p className="text-sm text-muted-foreground mt-0.5">매일 아침, 따뜻한 메시지</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-muted-foreground">
              {isActive ? "활성" : "정지"}
            </span>
            {isLoading ? (
              <Skeleton className="w-11 h-6 rounded-full" />
            ) : (
              <Switch 
                checked={isActive} 
                onCheckedChange={handleToggleActive}
                className="data-[state=checked]:bg-primary"
              />
            )}
          </div>
        </header>

        {isLoading ? (
          <div className="p-6 space-y-8">
            <div className="space-y-3">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-10 w-full rounded-xl" />
              <div className="flex gap-2">
                <Skeleton className="h-8 w-16 rounded-full" />
                <Skeleton className="h-8 w-20 rounded-full" />
                <Skeleton className="h-8 w-16 rounded-full" />
              </div>
            </div>
            <div className="space-y-3">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-32 w-full rounded-xl" />
            </div>
          </div>
        ) : (
          <main className="flex-1 px-6 py-8 space-y-12">
            
            {/* 1. Keyword Settings */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-primary">
                <Hash className="w-5 h-5" />
                <h2 className="text-lg font-medium text-foreground">키워드 설정</h2>
              </div>
              <p className="text-sm text-muted-foreground">
                이 키워드를 바탕으로 매일 새로운 메시지가 작성됩니다.
              </p>
              
              <div className="space-y-3">
                <Input 
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="예: 명언, 날씨, 오늘의 운세"
                  className="bg-card text-base py-6 rounded-xl border-border/60 focus-visible:ring-primary shadow-sm"
                />
                
                <div className="flex overflow-x-auto pb-2 -mx-2 px-2 gap-2 snap-x hide-scrollbar">
                  {keywords.map(kw => (
                    <button
                      key={kw.id}
                      onClick={() => setKeyword(kw.label)}
                      className={`
                        snap-start whitespace-nowrap px-4 py-2 rounded-full text-sm font-medium transition-all duration-200
                        ${keyword === kw.label 
                          ? 'bg-primary text-primary-foreground shadow-md' 
                          : 'bg-card text-muted-foreground border border-border hover:bg-secondary/50'
                        }
                      `}
                    >
                      {kw.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* 2. Send Time */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-primary">
                <Clock className="w-5 h-5" />
                <h2 className="text-lg font-medium text-foreground">발송 시간</h2>
              </div>
              <p className="text-sm text-muted-foreground">
                메시지를 받아볼 시간을 설정해주세요.
              </p>
              
              <div className="bg-card border border-border/60 rounded-2xl p-5 shadow-sm space-y-6">
                <div className="flex items-center justify-center gap-4 text-3xl font-medium tracking-tighter">
                  <div className="flex flex-col items-center gap-1">
                    <select 
                      value={sendHour}
                      onChange={(e) => setSendHour(Number(e.target.value))}
                      className="bg-transparent appearance-none text-center outline-none cursor-pointer focus:text-primary transition-colors"
                    >
                      {Array.from({ length: 24 }).map((_, i) => (
                        <option key={i} value={i}>
                          {i.toString().padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-muted-foreground font-normal">시</span>
                  </div>
                  <span className="text-muted-foreground/50 pb-4">:</span>
                  <div className="flex flex-col items-center gap-1">
                    <select 
                      value={sendMinute}
                      onChange={(e) => setSendMinute(Number(e.target.value))}
                      className="bg-transparent appearance-none text-center outline-none cursor-pointer focus:text-primary transition-colors"
                    >
                      {Array.from({ length: 60 }).map((_, i) => (
                        <option key={i} value={i}>
                          {i.toString().padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-muted-foreground font-normal">분</span>
                  </div>
                </div>

                <div className="flex justify-center gap-2">
                  {[0, 15, 30, 45].map(min => (
                    <button
                      key={min}
                      onClick={() => setSendMinute(min)}
                      className={`
                        px-3 py-1.5 rounded-lg text-sm font-medium transition-colors
                        ${sendMinute === min 
                          ? 'bg-secondary text-secondary-foreground' 
                          : 'text-muted-foreground hover:bg-secondary/30'
                        }
                      `}
                    >
                      {min.toString().padStart(2, '0')}분
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* 3. Recipients */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-primary">
                <Users className="w-5 h-5" />
                <h2 className="text-lg font-medium text-foreground">수신자 관리</h2>
              </div>
              <p className="text-sm text-muted-foreground">
                메시지를 받을 텔레그램 채팅방을 추가합니다.
              </p>

              <form onSubmit={handleAddRecipient} className="flex gap-2">
                <div className="flex-1 space-y-2">
                  <Input 
                    placeholder="이름 (예: 가족방)" 
                    value={newRecipientName}
                    onChange={(e) => setNewRecipientName(e.target.value)}
                    className="bg-card"
                  />
                  <Input 
                    placeholder="Chat ID" 
                    value={newRecipientChatId}
                    onChange={(e) => setNewRecipientChatId(e.target.value)}
                    className="bg-card text-sm"
                  />
                </div>
                <Button 
                  type="submit" 
                  disabled={createRecipient.isPending || !newRecipientName || !newRecipientChatId}
                  className="h-auto aspect-square p-0 w-[84px] rounded-xl flex flex-col items-center justify-center gap-1"
                >
                  {createRecipient.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
                  <span className="text-xs">추가</span>
                </Button>
              </form>

              <div className="space-y-2 mt-6">
                {recipients.length === 0 ? (
                  <div className="text-center py-10 bg-card rounded-xl border border-dashed border-border/80">
                    <p className="text-sm text-muted-foreground">등록된 수신자가 없습니다.</p>
                  </div>
                ) : (
                  recipients.map(recipient => (
                    <div 
                      key={recipient.id} 
                      className={`
                        flex items-center justify-between p-4 rounded-xl transition-all
                        ${recipient.isActive ? 'bg-card border border-border/60 shadow-sm' : 'bg-card/50 border border-transparent opacity-60'}
                      `}
                    >
                      <div className="flex-1 min-w-0 pr-4">
                        <p className="font-medium text-foreground truncate">{recipient.name}</p>
                        <p className="text-xs text-muted-foreground font-mono mt-0.5 truncate">
                          {recipient.telegramChatId.substring(0, 3)}...{recipient.telegramChatId.substring(recipient.telegramChatId.length - 4)}
                        </p>
                      </div>
                      
                      <div className="flex items-center gap-3">
                        <Switch 
                          checked={recipient.isActive}
                          onCheckedChange={() => handleToggleRecipient(recipient.id, recipient.isActive)}
                          disabled={updateRecipient.isPending}
                        />
                        <button 
                          onClick={() => handleDeleteRecipient(recipient.id)}
                          disabled={deleteRecipient.isPending}
                          className="p-2 text-muted-foreground hover:text-destructive transition-colors rounded-lg hover:bg-destructive/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </main>
        )}

        {/* Sticky Bottom Save Button */}
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent pointer-events-none flex justify-center z-20">
          <div className="w-full max-w-[430px] pointer-events-auto px-2">
            <Button 
              size="lg" 
              className="w-full rounded-2xl py-6 text-base font-medium shadow-lg hover:shadow-xl transition-all"
              onClick={handleSave}
              disabled={updateSettings.isPending || isLoading}
            >
              {updateSettings.isPending ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin mr-2" />
                  저장 중...
                </>
              ) : (
                "저장하기"
              )}
            </Button>
          </div>
        </div>
        
      </div>

      <style>{`
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </div>
  );
}
