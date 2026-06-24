import { useState, useEffect, useRef } from "react";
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
  getListKeywordsQueryKey,
  useGetWeather,
  getGetWeatherQueryKey,
  useGenerateMessage,
  useGetTelegramStatus,
  useSendTelegramMessage,
  useLookupTelegramChats,
  getLookupTelegramChatsQueryKey,
  useGetLogs,
  getGetLogsQueryKey,
  useClearLogs,
  useTriggerManualRun,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import {
  Plus,
  Trash2,
  Clock,
  Users,
  Hash,
  Loader2,
  MapPin,
  CloudSun,
  Wind,
  Droplets,
  Thermometer,
  RefreshCw,
  AlertCircle,
  Sparkles,
  Copy,
  Check,
  Send,
  Bot,
  ChevronDown,
  History,
  PlayCircle,
  XCircle,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

export default function Home() {
  const queryClient = useQueryClient();

  const { data: settings, isLoading: isSettingsLoading } = useGetSettings({
    query: { queryKey: getGetSettingsQueryKey() },
  });
  const { data: keywords = [], isLoading: isKeywordsLoading } = useListKeywords({
    query: { queryKey: getListKeywordsQueryKey() },
  });
  const { data: recipients = [], isLoading: isRecipientsLoading } = useListRecipients({
    query: { queryKey: getListRecipientsQueryKey() },
  });

  const updateSettings = useUpdateSettings();
  const createRecipient = useCreateRecipient();
  const updateRecipient = useUpdateRecipient();
  const deleteRecipient = useDeleteRecipient();

  const [isActive, setIsActive] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [sendHour, setSendHour] = useState(8);
  const [sendMinute, setSendMinute] = useState(0);
  const [city, setCity] = useState("Seoul");
  const [cityInput, setCityInput] = useState("Seoul");

  const initialized = useRef(false);

  useEffect(() => {
    if (settings && !initialized.current) {
      setIsActive(settings.isActive);
      setKeyword(settings.keyword);
      setSendHour(settings.sendHour);
      setSendMinute(settings.sendMinute);
      const savedCity = settings.city ?? "Seoul";
      setCity(savedCity);
      setCityInput(savedCity);
      initialized.current = true;
    }
  }, [settings]);

  const {
    data: weather,
    isLoading: isWeatherLoading,
    error: weatherError,
    refetch: refetchWeather,
    isFetching: isWeatherFetching,
  } = useGetWeather(
    { city },
    { query: { queryKey: getGetWeatherQueryKey({ city }), retry: false } }
  );

  const handleCitySearch = () => {
    const trimmed = cityInput.trim();
    if (!trimmed) return;
    setCity(trimmed);
    setTimeout(() => {
      queryClient.invalidateQueries({ queryKey: getGetWeatherQueryKey({ city: trimmed }) });
    }, 50);
  };

  const handleSave = () => {
    updateSettings.mutate(
      {
        data: {
          isActive,
          keyword: keyword || "아침 인사",
          sendHour,
          sendMinute,
          timezone: settings?.timezone ?? "Asia/Seoul",
          city,
        },
      },
      {
        onSuccess: (newSettings) => {
          queryClient.setQueryData(getGetSettingsQueryKey(), newSettings);
          toast({ title: "저장 완료", description: "자동발송 설정이 저장되었습니다." });
        },
        onError: () => {
          toast({ title: "오류", description: "설정 저장 중 오류가 발생했습니다.", variant: "destructive" });
        },
      }
    );
  };

  const handleToggleActive = (checked: boolean) => {
    setIsActive(checked);
    updateSettings.mutate(
      {
        data: {
          isActive: checked,
          keyword: keyword || "아침 인사",
          sendHour,
          sendMinute,
          timezone: settings?.timezone ?? "Asia/Seoul",
          city,
        },
      },
      {
        onSuccess: (newSettings) => {
          queryClient.setQueryData(getGetSettingsQueryKey(), newSettings);
          toast({
            title: checked ? "자동발송 활성화" : "자동발송 비활성화",
            description: checked ? "매일 정해진 시간에 발송됩니다." : "발송이 일시 중지됩니다.",
          });
        },
      }
    );
  };

  const handleAddRecipient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRecipientName.trim() || !newRecipientChatId.trim()) return;
    createRecipient.mutate(
      { data: { name: newRecipientName, telegramChatId: newRecipientChatId, isActive: true } },
      {
        onSuccess: (newRecipient) => {
          queryClient.setQueryData(getListRecipientsQueryKey(), (old: unknown) => {
            if (Array.isArray(old)) return [...old, newRecipient];
            return [newRecipient];
          });
          setNewRecipientName("");
          setNewRecipientChatId("");
          toast({ title: "수신자 추가됨", description: `${newRecipientName}님이 추가되었습니다.` });
        },
      }
    );
  };

  const handleToggleRecipient = (id: number, currentActive: boolean) => {
    const recipient = recipients.find((r) => r.id === id);
    if (!recipient) return;
    updateRecipient.mutate(
      { id, data: { name: recipient.name, telegramChatId: recipient.telegramChatId, isActive: !currentActive } },
      {
        onSuccess: (updated) => {
          queryClient.setQueryData(getListRecipientsQueryKey(), (old: unknown) => {
            if (Array.isArray(old)) return (old as typeof recipients).map((r) => (r.id === id ? updated : r));
            return old;
          });
        },
      }
    );
  };

  const handleDeleteRecipient = (id: number) => {
    deleteRecipient.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.setQueryData(getListRecipientsQueryKey(), (old: unknown) => {
            if (Array.isArray(old)) return (old as typeof recipients).filter((r) => r.id !== id);
            return old;
          });
          toast({ title: "삭제 완료", description: "수신자가 삭제되었습니다." });
        },
      }
    );
  };

  const [newRecipientName, setNewRecipientName] = useState("");
  const [newRecipientChatId, setNewRecipientChatId] = useState("");
  const [showChatLookup, setShowChatLookup] = useState(false);

  const {
    data: lookupData,
    isFetching: isLookupFetching,
    refetch: refetchLookup,
    error: lookupError,
  } = useLookupTelegramChats({
    query: {
      queryKey: getLookupTelegramChatsQueryKey(),
      enabled: showChatLookup,
      retry: false,
    },
  });

  // AI message generation
  const generateMessage = useGenerateMessage();
  const [generatedMessage, setGeneratedMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [selectedTone, setSelectedTone] = useState<string | null>(null);

  const TONE_OPTIONS = [
    { value: "lover",     label: "연인",     icon: "♡" },
    { value: "children",  label: "자녀",     icon: "☀" },
    { value: "parents",   label: "부모님",   icon: "🙏" },
    { value: "business",  label: "비즈니스", icon: "💼" },
    { value: "friend",    label: "친구",     icon: "✌" },
    { value: "colleague", label: "동료",     icon: "🤝" },
  ] as const;

  const handleGenerateMessage = () => {
    generateMessage.mutate(
      {
        data: {
          keyword,
          weather: weather ?? undefined,
          recipientName: recipients.find((r) => r.isActive)?.name,
          tone: (selectedTone as "lover" | "children" | "parents" | "business" | "friend" | "colleague") ?? undefined,
        },
      },
      {
        onSuccess: (result) => {
          setGeneratedMessage(result.message);
        },
        onError: () => {
          toast({ title: "메시지 생성 실패", description: "AI 메시지 생성 중 오류가 발생했습니다.", variant: "destructive" });
        },
      }
    );
  };

  const handleCopyMessage = async () => {
    if (!generatedMessage) return;
    await navigator.clipboard.writeText(generatedMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Telegram dispatch
  const { data: telegramStatus } = useGetTelegramStatus();
  const sendTelegram = useSendTelegramMessage();
  const [sendTarget, setSendTarget] = useState<string>("all"); // "all" or recipient id
  const [sendSuccess, setSendSuccess] = useState<{ name: string; count: number } | null>(null);
  const [showSendPicker, setShowSendPicker] = useState(false);

  const activeRecipients = recipients.filter((r) => r.isActive);

  const handleSendTelegram = async (recipientId?: number) => {
    if (!generatedMessage) return;
    setShowSendPicker(false);

    const targets =
      recipientId != null
        ? recipients.filter((r) => r.id === recipientId)
        : activeRecipients;

    if (targets.length === 0) {
      toast({ title: "수신자 없음", description: "활성화된 수신자가 없습니다. 수신자를 먼저 추가하세요.", variant: "destructive" });
      return;
    }

    let successCount = 0;
    for (const r of targets) {
      try {
        await sendTelegram.mutateAsync({
          data: { message: generatedMessage, chatId: r.telegramChatId, recipientName: r.name },
        });
        successCount++;
      } catch {
        toast({ title: `${r.name} 발송 실패`, description: "텔레그램 발송 중 오류가 발생했습니다.", variant: "destructive" });
      }
    }

    if (successCount > 0) {
      setSendSuccess({ name: targets[0].name, count: successCount });
      toast({
        title: "발송 완료! ✈️",
        description: `${successCount}명에게 텔레그램 메시지를 전송했습니다.`,
      });
      setTimeout(() => setSendSuccess(null), 5000);
    }
  };

  // Logs
  const { data: logs = [], refetch: refetchLogs } = useGetLogs(
    { limit: 20 },
    { query: { queryKey: getGetLogsQueryKey({ limit: 20 }), refetchInterval: 30000 } }
  );
  const clearLogs = useClearLogs();
  const triggerManualRun = useTriggerManualRun();

  const handleManualRun = () => {
    triggerManualRun.mutate(undefined, {
      onSuccess: () => {
        toast({ title: "수동 발송 시작", description: "날씨→메시지→텔레그램 파이프라인이 실행됩니다." });
        setTimeout(() => {
          queryClient.invalidateQueries({ queryKey: getGetLogsQueryKey({ limit: 20 }) });
        }, 4000);
      },
      onError: () => {
        toast({ title: "실행 실패", description: "수동 발송 시작 중 오류가 발생했습니다.", variant: "destructive" });
      },
    });
  };

  const handleClearLogs = () => {
    clearLogs.mutate(undefined, {
      onSuccess: () => {
        queryClient.setQueryData(getGetLogsQueryKey({ limit: 20 }), []);
        toast({ title: "로그 삭제 완료" });
      },
    });
  };

  const isLoading = isSettingsLoading || isKeywordsLoading || isRecipientsLoading;

  // ApiError shape: { status, data: { error, message } }
  const weatherErrData = weatherError
    ? (weatherError as { status?: number; data?: { error?: string; message?: string } })?.data
    : null;
  const weatherErrorMsg =
    weatherErrData?.message ?? weatherErrData?.error ?? (weatherError ? "날씨 정보를 불러올 수 없습니다" : null);
  const isKeyActivating = weatherErrData?.error === "API_KEY_NOT_ACTIVE";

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
            <Skeleton className="h-32 w-full rounded-2xl" />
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

            {/* 0. Weather Card */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-primary">
                <CloudSun className="w-5 h-5" />
                <h2 className="text-lg font-medium text-foreground">오늘 날씨</h2>
              </div>
              <p className="text-sm text-muted-foreground">
                메시지 생성에 활용되는 날씨 정보입니다.
              </p>

              {/* City search */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    value={cityInput}
                    onChange={(e) => setCityInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleCitySearch()}
                    placeholder="도시명 (영문, 예: Seoul)"
                    className="pl-9 bg-card border-border/60"
                  />
                </div>
                <Button
                  variant="outline"
                  onClick={handleCitySearch}
                  disabled={isWeatherFetching}
                  className="shrink-0"
                >
                  {isWeatherFetching ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                </Button>
              </div>

              {/* Weather display */}
              {isWeatherLoading ? (
                <Skeleton className="h-[120px] w-full rounded-2xl" />
              ) : weatherError ? (
                <div className="bg-card border border-border/60 rounded-2xl p-5 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {isKeyActivating ? "API 키 활성화 대기 중" : "날씨 정보 오류"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {isKeyActivating
                        ? "OpenWeatherMap 신규 키는 활성화까지 최대 2시간이 소요됩니다. 잠시 후 다시 시도해주세요."
                        : weatherErrorMsg}
                    </p>
                  </div>
                </div>
              ) : weather ? (
                <div className="bg-card border border-border/60 rounded-2xl p-5 shadow-sm">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <p className="text-3xl font-semibold text-foreground tracking-tight">
                        {weather.currentTemp}
                      </p>
                      <p className="text-sm text-muted-foreground mt-1">{weather.weather}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-foreground">{weather.city}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{weather.skyState}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3 pt-4 border-t border-border/40">
                    <div className="flex flex-col items-center gap-1">
                      <Thermometer className="w-4 h-4 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">체감</p>
                      <p className="text-sm font-medium">{weather.feelsLike}</p>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <Droplets className="w-4 h-4 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">습도</p>
                      <p className="text-sm font-medium">{weather.humidity}</p>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <Wind className="w-4 h-4 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">바람</p>
                      <p className="text-sm font-medium">{weather.windSpeed}</p>
                    </div>
                  </div>
                </div>
              ) : null}
            </section>

            {/* 0-1. AI Message Preview */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-primary">
                <Sparkles className="w-5 h-5" />
                <h2 className="text-lg font-medium text-foreground">오늘의 메시지 미리보기</h2>
              </div>
              <p className="text-sm text-muted-foreground">
                현재 키워드와 날씨로 AI가 메시지를 생성합니다.
              </p>

              {/* Tone selector */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  톤앤매너 — 수신자와의 관계
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {TONE_OPTIONS.map((t) => (
                    <button
                      key={t.value}
                      onClick={() => setSelectedTone(selectedTone === t.value ? null : t.value)}
                      className={`
                        relative flex flex-col items-center justify-center gap-1 px-2 py-3 rounded-xl text-sm font-medium transition-all duration-200 border
                        ${selectedTone === t.value
                          ? "bg-primary text-primary-foreground border-primary shadow-md scale-[1.02]"
                          : "bg-card text-muted-foreground border-border/60 hover:border-primary/40 hover:bg-secondary/30"
                        }
                      `}
                    >
                      <span className="text-base leading-none">{t.icon}</span>
                      <span className="text-xs">{t.label}</span>
                      {selectedTone === t.value && (
                        <span className="absolute top-1 right-1.5 text-[9px] font-bold opacity-70">✓</span>
                      )}
                    </button>
                  ))}
                </div>
                {!selectedTone && (
                  <p className="text-xs text-muted-foreground/60 text-center">
                    선택하지 않으면 일반 톤으로 생성됩니다
                  </p>
                )}
              </div>

              {/* Generated message card */}
              <div className="bg-card border border-border/60 rounded-2xl p-5 shadow-sm space-y-4 min-h-[96px]">
                {generatedMessage ? (
                  <div className="space-y-3">
                    {selectedTone && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                          {TONE_OPTIONS.find(t => t.value === selectedTone)?.icon}{" "}
                          {TONE_OPTIONS.find(t => t.value === selectedTone)?.label} 톤
                        </span>
                      </div>
                    )}
                    <p className="text-base text-foreground leading-relaxed break-words">
                      {generatedMessage}
                    </p>
                    <div className="flex gap-2 pt-1 flex-wrap">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleCopyMessage}
                        className="flex items-center gap-1.5 text-xs"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied ? "복사됨" : "복사하기"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleGenerateMessage}
                        disabled={generateMessage.isPending}
                        className="flex items-center gap-1.5 text-xs"
                      >
                        {generateMessage.isPending ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        다시 생성
                      </Button>
                    </div>

                    {/* Telegram send */}
                    {sendSuccess && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-green-50 border border-green-200 text-green-700 text-xs font-medium">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        {sendSuccess.count}명에게 전송 완료!
                      </div>
                    )}

                    <div className="pt-1 space-y-2">
                      {telegramStatus?.configured ? (
                        <div className="relative">
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => handleSendTelegram()}
                              disabled={sendTelegram.isPending || activeRecipients.length === 0}
                              className="flex-1 flex items-center gap-1.5 text-xs bg-blue-500 hover:bg-blue-600 text-white rounded-xl"
                            >
                              {sendTelegram.isPending ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                              {sendTelegram.isPending
                                ? "발송 중..."
                                : activeRecipients.length === 0
                                ? "수신자 없음"
                                : `전체 발송 (${activeRecipients.length}명)`}
                            </Button>
                            {activeRecipients.length > 1 && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setShowSendPicker((v) => !v)}
                                className="px-2.5 rounded-xl border-border/60"
                              >
                                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showSendPicker ? "rotate-180" : ""}`} />
                              </Button>
                            )}
                          </div>

                          {showSendPicker && (
                            <div className="absolute left-0 right-0 mt-1.5 bg-card border border-border/60 rounded-xl shadow-lg overflow-hidden z-10">
                              {activeRecipients.map((r) => (
                                <button
                                  key={r.id}
                                  onClick={() => handleSendTelegram(r.id)}
                                  className="w-full text-left px-4 py-2.5 text-sm hover:bg-secondary/50 flex items-center gap-2 border-b border-border/30 last:border-0"
                                >
                                  <Send className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                  <span className="font-medium">{r.name}</span>
                                  <span className="text-xs text-muted-foreground ml-auto">{r.telegramChatId}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-xs">
                          <Bot className="w-3.5 h-3.5 shrink-0" />
                          봇 토큰 미설정 — 텔레그램 발송을 사용하려면 <span className="font-semibold">TELEGRAM_BOT_TOKEN</span> 환경변수를 추가하세요
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-2 gap-2">
                    {generateMessage.isPending ? (
                      <>
                        <Loader2 className="w-7 h-7 text-primary animate-spin" />
                        <p className="text-sm text-muted-foreground">
                          {selectedTone
                            ? `${TONE_OPTIONS.find(t => t.value === selectedTone)?.label} 톤으로 작성 중...`
                            : "AI가 메시지를 작성 중입니다..."}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground text-center">
                        키워드 <span className="font-medium text-primary">"{keyword || "응원"}"</span>
                        {selectedTone && (
                          <> · <span className="font-medium text-primary">
                            {TONE_OPTIONS.find(t => t.value === selectedTone)?.label} 톤
                          </span></>
                        )}
                        으로<br />오늘의 메시지를 생성해보세요
                      </p>
                    )}
                  </div>
                )}
              </div>

              <Button
                onClick={handleGenerateMessage}
                disabled={generateMessage.isPending || !keyword}
                className="w-full rounded-xl py-5 font-medium gap-2"
                variant={generatedMessage ? "outline" : "default"}
              >
                {generateMessage.isPending ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> 생성 중...</>
                ) : (
                  <><Sparkles className="w-4 h-4" /> AI 메시지 생성하기</>
                )}
              </Button>
            </section>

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
                  {keywords.map((kw) => (
                    <button
                      key={kw.id}
                      onClick={() => setKeyword(kw.label)}
                      className={`
                        snap-start whitespace-nowrap px-4 py-2 rounded-full text-sm font-medium transition-all duration-200
                        ${keyword === kw.label
                          ? "bg-primary text-primary-foreground shadow-md"
                          : "bg-card text-muted-foreground border border-border hover:bg-secondary/50"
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
                          {i.toString().padStart(2, "0")}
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
                          {i.toString().padStart(2, "0")}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-muted-foreground font-normal">분</span>
                  </div>
                </div>

                <div className="flex justify-center gap-2">
                  {[0, 15, 30, 45].map((min) => (
                    <button
                      key={min}
                      onClick={() => setSendMinute(min)}
                      className={`
                        px-3 py-1.5 rounded-lg text-sm font-medium transition-colors
                        ${sendMinute === min
                          ? "bg-secondary text-secondary-foreground"
                          : "text-muted-foreground hover:bg-secondary/30"
                        }
                      `}
                    >
                      {min.toString().padStart(2, "0")}분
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
                  <div className="flex gap-2">
                    <Input
                      placeholder="Chat ID"
                      value={newRecipientChatId}
                      onChange={(e) => setNewRecipientChatId(e.target.value)}
                      className="bg-card text-sm"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0 text-xs px-3 h-10"
                      onClick={() => {
                        setShowChatLookup((v) => !v);
                        if (!showChatLookup) refetchLookup();
                      }}
                    >
                      <Bot className="w-3.5 h-3.5 mr-1" />
                      찾기
                    </Button>
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={createRecipient.isPending || !newRecipientName || !newRecipientChatId}
                  className="h-auto aspect-square p-0 w-[84px] rounded-xl flex flex-col items-center justify-center gap-1"
                >
                  {createRecipient.isPending ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Plus className="w-5 h-5" />
                  )}
                  <span className="text-xs">추가</span>
                </Button>
              </form>

              {/* Chat ID Lookup Panel */}
              {showChatLookup && (
                <div className="rounded-xl border border-border/60 bg-card/50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-foreground flex items-center gap-1.5">
                      <Bot className="w-4 h-4 text-primary" />
                      봇에서 Chat ID 찾기
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => refetchLookup()}
                      disabled={isLookupFetching}
                    >
                      {isLookupFetching ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                    </Button>
                  </div>

                  {isLookupFetching ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      봇 메시지 기록 조회 중…
                    </div>
                  ) : lookupError ? (
                    <div className="text-sm text-destructive py-1">조회 실패. 봇 토큰을 확인하세요.</div>
                  ) : lookupData && lookupData.chats.length > 0 ? (
                    <div className="space-y-2">
                      {lookupData.chats.map((c) => (
                        <button
                          key={c.chatId}
                          type="button"
                          onClick={() => {
                            setNewRecipientChatId(c.chatId);
                            if (!newRecipientName) {
                              setNewRecipientName(c.username ? `@${c.username}` : c.firstName);
                            }
                            setShowChatLookup(false);
                          }}
                          className="w-full flex items-center justify-between p-3 rounded-lg border border-border/60 bg-background hover:bg-secondary/40 hover:border-primary/40 transition-all text-left"
                        >
                          <div>
                            <p className="text-sm font-medium text-foreground">
                              {c.firstName}{c.lastName ? ` ${c.lastName}` : ""}
                              {c.username && (
                                <span className="text-xs text-muted-foreground ml-1.5">@{c.username}</span>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground font-mono mt-0.5">{c.chatId}</p>
                          </div>
                          <span className="text-xs text-primary font-medium shrink-0 ml-2">선택 →</span>
                        </button>
                      ))}
                    </div>
                  ) : lookupData && lookupData.chats.length === 0 ? (
                    <div className="space-y-2">
                      <p className="text-sm text-muted-foreground">
                        봇에 메시지를 보낸 기록이 없습니다.
                      </p>
                      <div className="rounded-lg bg-secondary/30 p-3 space-y-1">
                        <p className="text-xs font-medium text-foreground">Chat ID를 찾으려면:</p>
                        <ol className="text-xs text-muted-foreground space-y-1 list-decimal list-inside">
                          <li>
                            텔레그램에서{" "}
                            <span className="font-mono font-medium text-foreground">
                              @{lookupData.botUsername ?? "봇"}
                            </span>
                            을 검색합니다
                          </li>
                          <li>
                            <span className="font-mono font-medium text-foreground">/start</span> 메시지를 보냅니다
                          </li>
                          <li>위 새로고침 버튼을 누릅니다</li>
                        </ol>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}

              <div className="space-y-2 mt-6">
                {recipients.length === 0 ? (
                  <div className="text-center py-10 bg-card rounded-xl border border-dashed border-border/80">
                    <p className="text-sm text-muted-foreground">등록된 수신자가 없습니다.</p>
                  </div>
                ) : (
                  recipients.map((recipient) => (
                    <div
                      key={recipient.id}
                      className={`
                        flex items-center justify-between p-4 rounded-xl transition-all
                        ${recipient.isActive
                          ? "bg-card border border-border/60 shadow-sm"
                          : "bg-card/50 border border-transparent opacity-60"
                        }
                      `}
                    >
                      <div className="flex-1 min-w-0 pr-4">
                        <p className="font-medium text-foreground truncate">{recipient.name}</p>
                        <p className="text-xs text-muted-foreground font-mono mt-0.5 truncate">
                          {recipient.telegramChatId.length > 7
                            ? `${recipient.telegramChatId.substring(0, 3)}...${recipient.telegramChatId.substring(recipient.telegramChatId.length - 4)}`
                            : recipient.telegramChatId}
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
            {/* 4. Dispatch Logs */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-primary">
                  <History className="w-5 h-5" />
                  <h2 className="text-lg font-medium text-foreground">발송 로그</h2>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleManualRun}
                    disabled={triggerManualRun.isPending}
                    className="flex items-center gap-1.5 text-xs rounded-lg h-8 px-3"
                  >
                    {triggerManualRun.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <PlayCircle className="w-3.5 h-3.5 text-green-600" />
                    )}
                    지금 실행
                  </Button>
                  {logs.length > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={handleClearLogs}
                      disabled={clearLogs.isPending}
                      className="flex items-center gap-1 text-xs rounded-lg h-8 px-2 text-muted-foreground hover:text-destructive"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      지우기
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => refetchLogs()}
                    className="h-8 w-8 p-0 rounded-lg"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />
                  </Button>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                자동/수동 발송 내역입니다. 30초마다 자동 갱신됩니다.
              </p>

              {logs.length === 0 ? (
                <div className="text-center py-10 bg-card rounded-xl border border-dashed border-border/80 space-y-2">
                  <History className="w-8 h-8 text-muted-foreground/40 mx-auto" />
                  <p className="text-sm text-muted-foreground">아직 발송 기록이 없습니다.</p>
                  <p className="text-xs text-muted-foreground/60">
                    설정한 시간이 되거나 "지금 실행"을 누르면 여기에 기록됩니다.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {logs.map((log) => {
                    const isSuccess = log.status === "success";
                    const isPartial = log.status === "partial";
                    const dt = new Date(log.createdAt);
                    const timeStr = dt.toLocaleString("ko-KR", {
                      month: "numeric", day: "numeric",
                      hour: "2-digit", minute: "2-digit",
                    });
                    return (
                      <div
                        key={log.id}
                        className={`rounded-xl border p-4 space-y-2 transition-all ${
                          isSuccess
                            ? "bg-green-50/50 border-green-200/60"
                            : isPartial
                            ? "bg-amber-50/50 border-amber-200/60"
                            : "bg-red-50/50 border-red-200/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {isSuccess ? (
                              <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                            ) : isPartial ? (
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                            )}
                            <span className={`text-xs font-semibold ${
                              isSuccess ? "text-green-700" : isPartial ? "text-amber-700" : "text-red-600"
                            }`}>
                              {isSuccess ? "성공" : isPartial ? "부분 성공" : "실패"}
                            </span>
                            <span className="text-xs text-muted-foreground/60">
                              {log.triggeredBy === "manual" ? "수동" : "자동"}
                            </span>
                          </div>
                          <span className="text-xs text-muted-foreground">{timeStr}</span>
                        </div>

                        {log.messagePreview && (
                          <p className="text-xs text-foreground/80 leading-relaxed pl-6 line-clamp-2 break-words">
                            "{log.messagePreview}{(log.messagePreview?.length ?? 0) >= 80 ? "..." : ""}"
                          </p>
                        )}

                        <div className="pl-6 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          {log.city && <span>📍 {log.city}</span>}
                          {log.keyword && <span>🔑 {log.keyword}</span>}
                          {(log.recipientCount ?? 0) > 0 && (
                            <span>
                              👤 {log.successCount}/{log.recipientCount}명
                            </span>
                          )}
                          {log.failedStep && (
                            <span className="text-red-500">
                              ⚠ {log.failedStep === "weather" ? "날씨 조회" : log.failedStep === "message" ? "메시지 생성" : "발송"} 실패
                            </span>
                          )}
                        </div>

                        {log.errorMessage && (
                          <p className="text-xs text-red-500/80 pl-6 break-words">
                            {log.errorMessage}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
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
        .hide-scrollbar::-webkit-scrollbar { display: none; }
        .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
}
