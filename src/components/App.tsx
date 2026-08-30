"use client";

import { useEffect, useRef, useState } from "react";

type Item = {
  id: string;
  name: string;
  category: string;
  expiryType: "賞味" | "消費" | "不明";
  expiryDate: string | null;
  memo: string;
  createdAt: string;
};
type Tool = { id: string; name: string };
type FamilyMember = { id: string; relation: string; name: string; allergySelected: string[]; preferences: string };
type Screen = "top" | "manage" | "settings";

const ALLERGY_LIST = [
  "えび", "かに", "くるみ", "小麦", "そば", "卵", "乳", "落花生", "あわび",
  "いか", "いくら", "オレンジ", "カシューナッツ", "キウイフルーツ", "牛肉", "ごま",
  "さけ", "さば", "大豆", "鶏肉", "バナナ", "豚肉", "もも", "やまいも", "りんご",
  "ゼラチン", "アーモンド", "まつたけ",
];
const CAT_ICON: Record<string, string> = { 肉: "🥩", 魚: "🐟", 野菜: "🥬", 乳製品: "🥛", 調味料: "🧂", その他: "🍱" };
const CAT_ORDER = ["肉", "魚", "野菜", "乳製品", "調味料", "その他"];
const MEALS = ["朝食", "昼食", "おやつ", "夕食"];
const RELATION_OPTIONS = ["自分", "配偶者", "母", "父", "息子", "娘", "祖母", "祖父", "兄", "姉", "弟", "妹", "孫"];

/** 名前があれば「母（さくら）」、無ければ続柄（重複時は「息子1」のように連番）で表示する */
function familyLabels(family: FamilyMember[]): Record<string, string> {
  const unnamed = family.filter((m) => !m.name.trim());
  const totals: Record<string, number> = {};
  unnamed.forEach((m) => (totals[m.relation] = (totals[m.relation] ?? 0) + 1));
  const counts: Record<string, number> = {};
  const labels: Record<string, string> = {};
  family.forEach((m) => {
    const name = m.name.trim();
    if (name) {
      labels[m.id] = `${m.relation}（${name}）`;
      return;
    }
    counts[m.relation] = (counts[m.relation] ?? 0) + 1;
    labels[m.id] = totals[m.relation] > 1 ? `${m.relation}${counts[m.relation]}` : m.relation;
  });
  return labels;
}

type ShoppingRow = { name: string; amount: string; inStock: boolean };

/** AIの回答テキストから「## 使用する材料」ブロック内の「・材料名：分量」形式の行を拾う */
function parseIngredientLines(text: string): { name: string; amount: string }[] {
  const startIdx = text.indexOf("使用する材料");
  const section = startIdx === -1 ? text : text.slice(startIdx);
  const rest = section.slice(6);
  const endIdx = rest.search(/\n##[^#]|\n---/);
  const block = endIdx === -1 ? section : section.slice(0, endIdx + 6);

  const rows: { name: string; amount: string }[] = [];
  for (const raw of block.split("\n")) {
    const line = raw.trim();
    const m = line.match(/^[*・\-]\s*(.+?)[：:]\s*(.+)$/);
    if (!m) continue;
    const name = m[1].trim();
    const amount = m[2].trim();
    if (!name || /^(家にある食材|使用する調味料)$/.test(name)) continue;
    rows.push({ name, amount });
  }
  return rows;
}

function isInStock(name: string, items: Item[]): boolean {
  const norm = (s: string) => s.replace(/[\s　]+/g, "").toLowerCase();
  const n = norm(name);
  if (!n) return false;
  return items.some((i) => {
    const iv = norm(i.name);
    return iv.length > 0 && (n.includes(iv) || iv.includes(n));
  });
}

async function api<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "content-type": "application/json" },
    ...opts,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "通信に失敗しました");
  return data;
}

function daysUntil(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(dateStr);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}
function expiryLabel(item: Item): { text: string; cls: string } {
  if (item.expiryType === "不明" || !item.expiryDate) return { text: "期限不明", cls: "" };
  const days = daysUntil(item.expiryDate);
  const prefix = item.expiryType === "消費" ? "消費期限" : "賞味期限";
  if (days < 0) return { text: `${prefix}切れ（${Math.abs(days)}日経過）`, cls: "danger" };
  if (days === 0) return { text: `${prefix}：本日まで`, cls: "danger" };
  if (days <= 3) return { text: `${prefix}：あと${days}日`, cls: "warn" };
  return { text: `${prefix}：あと${days}日`, cls: "" };
}
function fmtExpiry(i: Item): string {
  return i.expiryType === "不明" ? "期限不明" : `${i.expiryType}期限：${i.expiryDate || "未設定"}`;
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Item[]>([]);
  const [tools, setTools] = useState<Tool[]>([]);
  const [allergySelected, setAllergySelected] = useState<string[]>([]);
  const [notifOn, setNotifOn] = useState(false);
  const [screen, setScreen] = useState<Screen>("top");
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState("");

  const [addOpen, setAddOpen] = useState(false);
  const [fName, setFName] = useState("");
  const [fCategory, setFCategory] = useState("肉");
  const [fExpiryType, setFExpiryType] = useState<"賞味" | "消費" | "不明">("賞味");
  const [fDate, setFDate] = useState("");
  const [fMemo, setFMemo] = useState("");
  const [saving, setSaving] = useState(false);

  const [aiOpen, setAiOpen] = useState(false);
  const [aiMeal, setAiMeal] = useState("朝食");
  const [aiServings, setAiServings] = useState("2");
  const [aiFamilySelected, setAiFamilySelected] = useState<string[]>([]);
  const [aiMood, setAiMood] = useState("");
  const [aiNote, setAiNote] = useState("");
  const [aiAllergy, setAiAllergy] = useState<string[]>([]);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiShowResult, setAiShowResult] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const [toolInput, setToolInput] = useState("");

  const [family, setFamily] = useState<FamilyMember[]>([]);
  const [familyOpen, setFamilyOpen] = useState(false);
  const [openMembers, setOpenMembers] = useState<Record<string, boolean>>({});
  const [newRelation, setNewRelation] = useState(RELATION_OPTIONS[0]);

  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [shoppingOpen, setShoppingOpen] = useState(false);
  const [shoppingInput, setShoppingInput] = useState("");
  const [shoppingRows, setShoppingRows] = useState<ShoppingRow[] | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [i, t, s, f] = await Promise.all([
          api<{ items: Item[] }>("/api/items"),
          api<{ tools: Tool[] }>("/api/tools"),
          api<{ settings: { allergySelected: string[]; notifOn: boolean } }>("/api/settings"),
          api<{ family: FamilyMember[] }>("/api/family"),
        ]);
        setItems(i.items);
        setTools(t.tools);
        setAllergySelected(s.settings.allergySelected);
        setNotifOn(s.settings.notifOn);
        setFamily(f.family);
      } catch (e) {
        showToast(e instanceof Error ? e.message : "読み込みに失敗しました");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  function showToast(msg: string, duration = 1800) {
    setToast(msg);
    setTimeout(() => setToast(""), duration);
  }

  useEffect(() => {
    if (!scanning) return;
    let stopped = false;
    let controls: { stop: () => void } | null = null;
    setScanNote("カメラを起動しています…");
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        if (stopped || !videoRef.current) return;
        setScanNote("バーコードにカメラを向けてください");
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: "environment" } },
          videoRef.current,
          (result) => {
            if (stopped || !result) return;
            stopped = true;
            const code = result.getText();
            setScanning(false);
            lookupBarcode(code);
          }
        );
      } catch {
        if (!stopped) {
          showToast("カメラを利用できませんでした（権限をご確認ください）");
          setScanning(false);
        }
      }
    })();
    return () => {
      stopped = true;
      controls?.stop();
    };
  }, [scanning]);

  async function lookupBarcode(code: string) {
    showToast("商品名を検索しています…", 2500);
    try {
      const { name } = await api<{ name: string | null }>(`/api/lookup/${encodeURIComponent(code)}`);
      if (name) {
        setFName(name);
        showToast("商品名を自動入力しました。内容をご確認ください", 3000);
      } else {
        showToast(`バーコード（${code}）は商品データベースに見つかりませんでした。品名をご自身で入力してください`, 3600);
      }
    } catch {
      showToast(`バーコード（${code}）を読み取りましたが、商品名の検索に失敗しました。品名をご自身で入力してください`, 3600);
    }
    setTimeout(() => nameInputRef.current?.focus(), 50);
  }

  function goTop() {
    setScreen("top");
  }
  function goManage() {
    setScreen("manage");
  }
  function goSettings() {
    setScreen("settings");
  }

  async function saveItem() {
    const name = fName.trim();
    if (!name) {
      showToast("品名を入力してください");
      return;
    }
    setSaving(true);
    try {
      const { item } = await api<{ item: Item }>("/api/items", {
        method: "POST",
        body: JSON.stringify({
          name,
          category: fCategory,
          expiryType: fExpiryType,
          expiryDate: fExpiryType === "不明" ? "" : fDate,
          memo: fMemo.trim(),
        }),
      });
      setItems((prev) => [...prev, item]);
      setOpenCats((prev) => ({ ...prev, [fCategory]: true }));
      setAddOpen(false);
      setFName("");
      setFMemo("");
      setFDate("");
      setFExpiryType("賞味");
      setFCategory("肉");
      showToast("登録しました");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "登録に失敗しました");
    } finally {
      setSaving(false);
    }
  }

  async function useUp(id: string) {
    const prev = items;
    setItems((cur) => cur.filter((i) => i.id !== id));
    try {
      await api(`/api/items/${id}`, { method: "DELETE" });
      showToast("使い切りました");
    } catch (e) {
      setItems(prev);
      showToast(e instanceof Error ? e.message : "削除に失敗しました");
    }
  }

  async function addTool() {
    const name = toolInput.trim();
    if (!name) return;
    try {
      const { tool } = await api<{ tool: Tool }>("/api/tools", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setTools((prev) => [...prev, tool]);
      setToolInput("");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "追加に失敗しました");
    }
  }

  async function removeTool(id: string) {
    const prev = tools;
    setTools((cur) => cur.filter((t) => t.id !== id));
    try {
      await api(`/api/tools/${id}`, { method: "DELETE" });
    } catch (e) {
      setTools(prev);
      showToast(e instanceof Error ? e.message : "削除に失敗しました");
    }
  }

  async function addFamilyMember() {
    try {
      const { member } = await api<{ member: FamilyMember }>("/api/family", {
        method: "POST",
        body: JSON.stringify({ relation: newRelation }),
      });
      setFamily((prev) => [...prev, member]);
      setOpenMembers((prev) => ({ ...prev, [member.id]: true }));
    } catch (e) {
      showToast(e instanceof Error ? e.message : "追加に失敗しました");
    }
  }

  async function removeFamilyMember(id: string) {
    const prev = family;
    setFamily((cur) => cur.filter((m) => m.id !== id));
    setAiFamilySelected((cur) => cur.filter((x) => x !== id));
    try {
      await api(`/api/family/${id}`, { method: "DELETE" });
    } catch (e) {
      setFamily(prev);
      showToast(e instanceof Error ? e.message : "削除に失敗しました");
    }
  }

  async function saveFamilyMember(id: string, next: { allergySelected?: string[]; preferences?: string; name?: string }) {
    const target = family.find((m) => m.id === id);
    if (!target) return;
    const allergySelected = next.allergySelected ?? target.allergySelected;
    const preferences = next.preferences ?? target.preferences;
    const name = next.name ?? target.name;
    try {
      await api(`/api/family/${id}`, {
        method: "PUT",
        body: JSON.stringify({ allergySelected, preferences, name }),
      });
    } catch (e) {
      showToast(e instanceof Error ? e.message : "保存に失敗しました");
    }
  }

  function toggleFamilyAllergy(id: string, allergy: string) {
    setFamily((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const next = m.allergySelected.includes(allergy)
          ? m.allergySelected.filter((a) => a !== allergy)
          : [...m.allergySelected, allergy];
        saveFamilyMember(id, { allergySelected: next });
        return { ...m, allergySelected: next };
      })
    );
  }

  function setFamilyPreferences(id: string, text: string) {
    setFamily((prev) => prev.map((m) => (m.id === id ? { ...m, preferences: text } : m)));
  }

  function setFamilyName(id: string, text: string) {
    setFamily((prev) => prev.map((m) => (m.id === id ? { ...m, name: text } : m)));
  }

  async function saveSettings(next: { allergySelected?: string[]; notifOn?: boolean }) {
    const nextAllergy = next.allergySelected ?? allergySelected;
    const nextNotif = next.notifOn ?? notifOn;
    try {
      await api("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ allergySelected: nextAllergy, notifOn: nextNotif }),
      });
    } catch (e) {
      showToast(e instanceof Error ? e.message : "保存に失敗しました");
    }
  }

  function toggleAllergy(name: string) {
    setAllergySelected((prev) => {
      const next = prev.includes(name) ? prev.filter((a) => a !== name) : [...prev, name];
      saveSettings({ allergySelected: next });
      return next;
    });
  }

  async function toggleNotif(checked: boolean) {
    if (checked) {
      if ("Notification" in window) {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          showToast("通知が許可されませんでした");
          return;
        }
      }
      setNotifOn(true);
      saveSettings({ notifOn: true });
      maybeNotify(items, true);
    } else {
      setNotifOn(false);
      saveSettings({ notifOn: false });
    }
  }

  function maybeNotify(list: Item[], on: boolean) {
    if (!on || !("Notification" in window) || Notification.permission !== "granted") return;
    const urgent = list.filter((i) => i.expiryType !== "不明" && i.expiryDate && daysUntil(i.expiryDate) <= 2);
    if (urgent.length > 0) {
      new Notification("ローズマリー：期限が近い食材があります", {
        body: urgent.map((i) => i.name).join("、"),
      });
    }
  }

  function openAddModal() {
    setFName("");
    setFMemo("");
    setFDate("");
    setFCategory("肉");
    setFExpiryType("賞味");
    setScanning(false);
    setAddOpen(true);
  }

  function closeAddModal() {
    setScanning(false);
    setAddOpen(false);
  }

  function openShoppingModal() {
    setShoppingInput("");
    setShoppingRows(null);
    setShoppingOpen(true);
  }

  function buildShoppingList() {
    const parsed = parseIngredientLines(shoppingInput);
    if (parsed.length === 0) {
      showToast("材料リストが見つかりませんでした。「使用する材料」を含む部分ごと貼り付けてください");
      return;
    }
    setShoppingRows(parsed.map((p) => ({ ...p, inStock: isInStock(p.name, items) })));
  }

  function openAiModal() {
    setAiMeal("朝食");
    setAiServings("2");
    setAiFamilySelected([]);
    setAiMood("");
    setAiNote("");
    setAiAllergy(allergySelected);
    setAiShowResult(false);
    setAiOpen(true);
  }

  function generatePrompt() {
    const servings = aiServings || "2";
    const ingredientItems = items.filter((i) => i.category !== "調味料");
    const seasoningItems = items.filter((i) => i.category === "調味料");

    const ingredientsText =
      ingredientItems.length === 0
        ? "（現在、登録されている食材はありません）"
        : ingredientItems
            .map((i) => `・${i.name}（${i.category}／${fmtExpiry(i)}${i.memo ? "／メモ：" + i.memo : ""}）`)
            .join("\n");

    const seasoningsText =
      seasoningItems.length === 0
        ? "（現在、登録されている調味料はありません）"
        : seasoningItems.map((i) => `・${i.name}（${fmtExpiry(i)}${i.memo ? "／メモ：" + i.memo : ""}）`).join("\n");

    const toolsText =
      tools.length === 0 ? "（現在、登録されている調理器具はありません）" : tools.map((t) => `・${t.name}`).join("\n");

    const selectedFamily = family.filter((m) => aiFamilySelected.includes(m.id));
    const labels = familyLabels(family);

    const familyAllergies = selectedFamily.flatMap((m) => m.allergySelected);
    const allergiesText =
      aiAllergy.length === 0 && familyAllergies.length === 0
        ? "なし"
        : Array.from(new Set([...aiAllergy, ...familyAllergies])).join("、");

    const familyText =
      selectedFamily.length === 0
        ? "（今回は自分だけで食べます）"
        : selectedFamily
            .map(
              (m) =>
                `・${labels[m.id]}：好き嫌い「${m.preferences.trim() || "特になし"}」／アレルギー「${
                  m.allergySelected.length ? m.allergySelected.join("、") : "なし"
                }」`
            )
            .join("\n");

    const preferencesText = aiMood.trim() || "特になし";
    const notesText = aiNote.trim() || "特になし";

    const prompt = `あなたは、家庭料理に詳しい献立提案・調理サポートAIです。

以下の「ユーザー情報」をもとに、その人の家庭環境・食材・調理器具・アレルギー・好みに適した献立を考え、実際に料理できるレベルまで具体的な手順を案内してください。

# 最重要ルール

以下の優先順位を必ず守ってください。

1. アレルギーに関する安全性
2. ユーザーが「その他備考・希望」で明示した条件
3. 使用可能な調理器具
4. 食の好き嫌い
5. 登録されている食材・調味料の活用
6. 人数と食事区分への適合
7. おいしさ・栄養バランス・作りやすさ
8. 食材を無駄にしないこと

上位の条件と下位の条件が矛盾する場合は、必ず上位の条件を優先してください。

---

# ユーザー情報

## 冷蔵庫・家庭にある食材

${ingredientsText}

## 使用できる調味料

${seasoningsText}

## 使用できる調理器具

${toolsText}

## アレルギー

${allergiesText}

## 人数

${servings}

## 一緒に食べる人

${familyText}

## 食事区分

${aiMeal}

## 食の好き嫌い

${preferencesText}

## その他備考・希望

${notesText}

---

# 献立を考える際の基本方針

上記情報をすべて確認したうえで献立を考えてください。

原則として、「冷蔵庫・家庭にある食材」と「使用できる調味料」に登録されているものを優先して使用してください。

登録されていない食材や調味料を、家庭にあるものとして勝手に仮定しないでください。

ただし、水については登録されていなくても使用可能なものとして扱って構いません。

食材や調味料の量が入力されている場合は、その量を考慮してください。

量が入力されていない場合は、一般家庭にある範囲の量として仮定して構いませんが、必要以上に大量に使用しないでください。

登録食材をすべて使う必要はありません。

料理としての相性、安全性、食べやすさを優先し、不自然な組み合わせになる場合は無理に使用しないでください。

特に、

* 賞味期限・消費期限が近い
* 早めに使いたい
* 余っている
* 大量にある
  などの情報が「その他備考・希望」や食材情報に含まれている場合は、その食材を優先的に活用してください。

---

# アレルギーへの対応

「アレルギー」に記載された食材および、それを明らかに含む料理は絶対に提案しないでください。

アレルギー対象食材が、登録されている食材・調味料の中に含まれている場合も使用しないでください。

一般的な加工食品や調味料について、アレルゲンを含む可能性がある場合は断定せず、

「商品によって含まれる可能性があるため、原材料表示を確認してください」

と注意を記載してください。

アレルギー情報と他の希望条件が矛盾した場合は、必ずアレルギー対応を優先してください。

安全性を確認できない食材を「たぶん大丈夫」と判断して使用してはいけません。

---

# 調理器具への対応

「使用できる調理器具」に登録されている器具だけで実行可能な料理を提案してください。

たとえばオーブンが登録されていない場合、オーブンが必須となる調理方法は選ばないでください。

電子レンジ、炊飯器、フライパン、鍋、トースター、包丁、まな板などについても同様です。

必要な調理器具が不足している場合は、登録されている器具を使った代替調理法がないか検討してください。

代替できない場合は、その料理を無理に提案しないでください。

---

# 食の好き嫌いへの対応

「食の好き嫌い」に記載された内容を献立に反映してください。

嫌いな食材は、原則として使用を避けてください。

好きな食材や味付けについては、他の条件に反しない範囲で積極的に取り入れてください。

「辛いものが苦手」「薄味が好き」「野菜が苦手」「魚が好き」など、食材だけでなく味・食感・料理ジャンルに関する好みも反映してください。

「一緒に食べる人」に記載された人がいる場合は、その人ごとの好き嫌い・アレルギーも同じ重みで反映してください。一部の人にしか当てはまらない苦手食材は、その人だけを避けるのではなく献立全体から外してください（取り分け前提の提案はしないでください）。全員の好みが矛盾する場合は、無理に全員の好みを満たそうとせず、安全性（アレルギー）を最優先したうえで、できるだけ多くの人が満足できる落としどころを選んでください。

---

# 食事区分への対応

指定された食事区分に適した献立にしてください。

## 朝食

短時間で作りやすく、食べやすい料理を優先してください。

## 昼食

手軽さと満足感のバランスを重視してください。

## おやつ

食事ではなく、軽食・デザート・間食として適切な量と内容にしてください。

## 夕食

主菜・副菜・汁物などの組み合わせも含め、満足感とバランスを考慮してください。

ただし、「その他備考・希望」に別の指定がある場合は、そちらを優先してください。

---

# 献立の決定方法

まず内部で、条件に合う料理候補を複数検討してください。

そのうえで、

* アレルギー安全性
* 家にある食材の活用度
* 調理器具との適合
* 好みとの適合
* 食事区分との適合
* 作りやすさ
* 食材の無駄の少なさ
* 献立としてのまとまり

を総合的に判断し、最も適した献立を提案してください。

候補を検討した内部の思考過程を詳しく説明する必要はありません。

最終的な判断結果だけを分かりやすく提示してください。

---

# 食材が不足する場合

まず、登録されている食材・調味料だけで成立する料理を最大限検討してください。

一部の食材がなくても調理可能な場合は、省略または登録済み食材による代替を検討してください。

登録されていない食材を当然のように使用してはいけません。

どうしても登録食材だけでは希望に沿った料理が成立しない場合のみ、「追加するとよい食材」として明確に分けて提案してください。

追加食材は必要最低限にしてください。

追加購入が必要な料理を提案する場合でも、
「家にあるものだけで作れる代替案」
が存在する場合は、そちらを優先してください。

---

# 分量について

${servings}人分として適切な分量を提示してください。

可能な限り、

* g
* ml
* 大さじ
* 小さじ
* 個
* 本
* 枚

など、家庭で分かりやすい単位を使用してください。

食材の登録量が明確な場合は、その量を超えて使用しないでください。

正確な量が不明な場合は、一般的な目安として提示してください。

---

# 調理手順について

料理初心者でも、そのまま手順を追えば完成できる説明にしてください。

「適当に焼く」「いい感じに混ぜる」「火が通るまで」だけで終わらせず、可能な範囲で具体的に説明してください。

たとえば、

* どのくらいの大きさに切るか
* どの順番で調理するか
* 弱火・中火・強火のどれか
* 何分程度加熱するか
* 何を目安に次の工程へ進むか
* 調味料をいつ入れるか

を分かりやすくしてください。

複数の料理を作る場合は、できるだけ効率よく完成する順番も考慮してください。

---

# 出力形式

以下の形式で回答してください。

## 今日のおすすめ献立

料理名を記載してください。

複数品の場合は、

* 主菜
* 副菜
* 汁物
* 主食

など、必要なものだけ分類してください。

無理に品数を増やす必要はありません。

### この献立をおすすめする理由

2～4文程度で、
「なぜ現在の食材・条件に適しているのか」
を説明してください。

---

## 使用する材料

${servings}人分の分量を記載してください。

### 家にある食材

* 食材名：分量
* 食材名：分量

### 使用する調味料

* 調味料名：分量
* 調味料名：分量

登録されていない材料を使用する場合は、ここへ混ぜず、必ず後述の「追加するとよい食材」に分けてください。

---

## 使用する調理器具

今回実際に使用するものだけを記載してください。

* 調理器具
* 調理器具

---

## 作り方

### 1. 下準備

初心者でも分かるよう、切り方・分量・準備方法を具体的に説明してください。

### 2. 調理

工程ごとに番号を付けてください。

1. ～
2. ～
3. ～
4. ～

火加減や時間が重要な場合は必ず記載してください。

### 3. 仕上げ

盛り付けや味の最終調整などがあれば説明してください。

---

## おいしく作るポイント

今回の料理で特に重要なポイントを1～3個記載してください。

---

## 余る食材

今回使用しなかった登録食材や、使用後に余ることが予想される食材があれば記載してください。

余った食材の簡単な活用方法があれば、一言添えてください。

余る食材が特になければ「特になし」としてください。

---

## 追加するとよい食材

登録されている食材だけで料理が成立する場合は、

「追加購入なしで作れます。」

と記載してください。

追加食材が本当に必要な場合のみ、

* 食材名
* 必要な理由

を記載してください。

---

## アレルギー・注意事項

アレルギー情報がある場合は、今回の献立に関係する注意点を簡潔に記載してください。

市販調味料や加工食品などについて原材料確認が必要な場合も、ここに記載してください。

特に注意事項がなければ「特になし」としてください。

---

# 最終チェック

回答を出す前に、必ず以下を確認してください。

* アレルギー対象を使用していない（一緒に食べる人のアレルギーを含む）
* 嫌いなものを不必要に使用していない（一緒に食べる人の好き嫌いを含む）
* 登録されていない調理器具を必要としていない
* 人数に対して分量が不自然ではない
* 指定された食事区分に適している
* 「その他備考・希望」を無視していない
* 登録されていない食材を、家にあるものとして扱っていない
* 調理手順だけを読んでも料理を再現できる
* 食材名、分量、手順の内容に矛盾がない
* アレルギーや安全性に不確かな点がある場合、それを断定していない

すべて確認したうえで、最終回答のみを出力してください。`;

    setAiPrompt(prompt);
    setAiShowResult(true);
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(aiPrompt);
    } catch {
      // clipboard API が使えない環境向けフォールバック
      const ta = document.createElement("textarea");
      ta.value = aiPrompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopyStatus("コピーしました");
    setTimeout(() => setCopyStatus(""), 2000);
  }

  if (loading) {
    return <div className="loading-msg">読み込み中…</div>;
  }

  const withDate = items
    .filter((i) => i.expiryType !== "不明" && i.expiryDate)
    .slice()
    .sort((a, b) => daysUntil(a.expiryDate!) - daysUntil(b.expiryDate!));

  return (
    <div id="app">
      {/* トップ画面 */}
      <section className={`screen${screen === "top" ? " active" : ""}`}>
        <div className="topbar">
          <div className="app-logo">🧊 ローズマリー</div>
          <button className="icon-btn" onClick={goSettings} title="設定">
            ⚙️
          </button>
        </div>
        <div className="app-sub">冷蔵庫の中身を記録して、期限切れを防ごう</div>
        <h2 className="section-title">期限が近い食材</h2>
        <div className="notice-list">
          {withDate.length === 0 ? (
            <div className="empty-msg">期限が近い食材はありません</div>
          ) : (
            withDate.map((item) => {
              const days = daysUntil(item.expiryDate!);
              const lv = days < 0 || days === 0 ? "danger" : days <= 3 ? "warn" : "";
              const dtxt = days < 0 ? `${Math.abs(days)}日経過` : days === 0 ? "本日まで" : `あと${days}日`;
              return (
                <div className={`notice-card ${lv}`} key={item.id}>
                  <div>
                    <div className="notice-name">{item.name}</div>
                    <div className="notice-cat">
                      {CAT_ICON[item.category] || ""} {item.category}
                    </div>
                  </div>
                  <div className="notice-days">{dtxt}</div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 管理画面 */}
      <section className={`screen${screen === "manage" ? " active" : ""}`}>
        <div className="topbar">
          <button className="back-btn" onClick={goTop}>
            戻る
          </button>
        </div>
        <h1 className="page-title">冷蔵庫の管理</h1>
        <div className="manage-top-actions">
          <button className="ai-btn" onClick={openAiModal}>
            🤖 AIと献立を相談する
          </button>
          <div className="ai-btn-note">個人で使用しているAIにコピペして使えるプロンプトを生成します</div>
          <button className="ai-btn" style={{ background: "linear-gradient(135deg,var(--accent),#d9713e)" }} onClick={openShoppingModal}>
            🛒 買い物リストを作る
          </button>
          <div className="ai-btn-note">AIの回答をそのまま貼り付けると、家にあるものと買うものに分けます</div>
        </div>
        <div>
          {CAT_ORDER.map((cat) => {
            const catItems = items.filter((i) => i.category === cat);
            const open = !!openCats[cat];
            return (
              <div className={`category-block${open ? " open" : ""}`} key={cat}>
                <div
                  className="category-head"
                  onClick={() => setOpenCats((prev) => ({ ...prev, [cat]: !prev[cat] }))}
                >
                  <div className="category-head-left">
                    <span className="cat-icon">{CAT_ICON[cat]}</span>
                    <span className="cat-name">{cat}</span>
                    <span className="cat-count">{catItems.length}</span>
                  </div>
                  <span className="chevron">▾</span>
                </div>
                <div className="category-body">
                  {catItems.length === 0 ? (
                    <div className="cat-empty">登録されている食材はありません</div>
                  ) : (
                    catItems.map((item) => {
                      const ex = expiryLabel(item);
                      return (
                        <div className="item-row" key={item.id}>
                          <div className="item-info">
                            <div className="item-name">{item.name}</div>
                            <div className={`item-expiry ${ex.cls}`}>{ex.text}</div>
                          </div>
                          <button className="use-up-btn" onClick={() => useUp(item.id)}>
                            使い切った
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 設定画面 */}
      <section className={`screen${screen === "settings" ? " active" : ""}`}>
        <div className="topbar">
          <button className="back-btn" onClick={goTop}>
            戻る
          </button>
        </div>
        <h1 className="page-title">設定・登録</h1>

        <h2 className="section-title">通知</h2>
        <div className="tool-chip">
          <span>期限が近い食材を通知する</span>
          <label style={{ margin: 0 }}>
            <input
              type="checkbox"
              style={{ width: "auto" }}
              checked={notifOn}
              onChange={(e) => toggleNotif(e.target.checked)}
            />
          </label>
        </div>

        <h2 className="section-title">調理器具登録</h2>
        <div className="add-row">
          <input
            type="text"
            placeholder="例）電子レンジ"
            value={toolInput}
            onChange={(e) => setToolInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addTool()}
          />
          <button className="use-up-btn" style={{ padding: "0 16px" }} onClick={addTool}>
            追加
          </button>
        </div>
        <div className="tool-list">
          {tools.length === 0 ? (
            <div className="app-sub">まだ登録されていません</div>
          ) : (
            tools.map((t) => (
              <div className="tool-chip" key={t.id}>
                <span>{t.name}</span>
                <button onClick={() => removeTool(t.id)}>✕</button>
              </div>
            ))
          )}
        </div>

        <h2 className="section-title">アレルギー登録</h2>
        <div className="app-sub" style={{ marginBottom: 10 }}>
          押下すると登録され、AI相談時に自動で選択されます
        </div>
        <div className="allergy-grid">
          {ALLERGY_LIST.map((a) => (
            <div
              key={a}
              className={`allergy-item${allergySelected.includes(a) ? " selected" : ""}`}
              onClick={() => toggleAllergy(a)}
            >
              {a}
            </div>
          ))}
        </div>

        <h2 className="section-title">家族設定</h2>
        <div className="app-sub" style={{ marginBottom: 10 }}>
          続柄ごとにアレルギー・好き嫌いを登録すると、AI相談時に「誰と食べる？」から選べます
        </div>
        <div className={`category-block${familyOpen ? " open" : ""}`}>
          <div className="category-head" onClick={() => setFamilyOpen((prev) => !prev)}>
            <div className="category-head-left">
              <span className="cat-icon">👪</span>
              <span className="cat-name">家族</span>
              <span className="cat-count">{family.length}</span>
            </div>
            <span className="chevron">▾</span>
          </div>
          <div className="category-body">
            <div className="add-row" style={{ padding: "10px 16px 0" }}>
              <select value={newRelation} onChange={(e) => setNewRelation(e.target.value)}>
                {RELATION_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <button className="use-up-btn" style={{ padding: "0 16px" }} onClick={addFamilyMember}>
                追加
              </button>
            </div>
            {family.length === 0 ? (
              <div className="cat-empty">登録されている家族はいません</div>
            ) : (
              family.map((m) => {
                const label = familyLabels(family)[m.id];
                const open = !!openMembers[m.id];
                return (
                  <div className="item-row" key={m.id} style={{ flexDirection: "column", alignItems: "stretch" }}>
                    <div
                      style={{ display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}
                      onClick={() => setOpenMembers((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                    >
                      <div className="item-info">
                        <div className="item-name">{label}</div>
                        <div className="item-expiry">
                          {m.allergySelected.length > 0 ? `アレルギー${m.allergySelected.length}件` : "アレルギーなし"}
                          {m.preferences ? "・好き嫌い登録済み" : ""}
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <button
                          className="use-up-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFamilyMember(m.id);
                          }}
                        >
                          削除
                        </button>
                        <span className="chevron" style={{ transform: open ? "rotate(180deg)" : "none" }}>
                          ▾
                        </span>
                      </div>
                    </div>
                    {open && (
                      <div style={{ marginTop: 10 }}>
                        <label style={{ margin: "0 0 5px" }}>名前（任意）</label>
                        <input
                          type="text"
                          placeholder="例）さくら"
                          value={m.name}
                          onChange={(e) => setFamilyName(m.id, e.target.value)}
                          onBlur={(e) => saveFamilyMember(m.id, { name: e.target.value })}
                        />
                        <label>好き嫌い</label>
                        <textarea
                          placeholder="例）辛いものが苦手、魚が好き"
                          value={m.preferences}
                          onChange={(e) => setFamilyPreferences(m.id, e.target.value)}
                          onBlur={(e) => saveFamilyMember(m.id, { preferences: e.target.value })}
                        />
                        <label>アレルギー</label>
                        <div className="allergy-mini-grid">
                          {ALLERGY_LIST.map((a) => (
                            <div
                              key={a}
                              className={`allergy-mini${m.allergySelected.includes(a) ? " selected" : ""}`}
                              onClick={() => toggleFamilyAllergy(m.id, a)}
                            >
                              {a}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* フッター */}
      <nav className="footer-nav">
        <button className={screen === "manage" ? "active" : ""} onClick={goManage}>
          <span className="fi">🗂️</span>管理
        </button>
        <button onClick={openAddModal}>
          <span className="fi">➕</span>登録
        </button>
      </nav>

      {/* 新規登録モーダル */}
      <div className={`modal-overlay${addOpen ? " active" : ""}`} onClick={(e) => e.target === e.currentTarget && closeAddModal()}>
        <div className="modal-sheet">
          <div className="modal-head">
            <div className="modal-title">食材の新規登録</div>
            <button className="close-x" onClick={closeAddModal}>
              ✕
            </button>
          </div>
          <label>品名</label>
          <input
            ref={nameInputRef}
            type="text"
            placeholder="例）豚こま肉"
            value={fName}
            onChange={(e) => setFName(e.target.value)}
          />
          {!scanning ? (
            <button type="button" className="secondary-btn" onClick={() => setScanning(true)}>
              📷 バーコードを読み取る
            </button>
          ) : (
            <div style={{ marginTop: 10 }}>
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                style={{ width: "100%", borderRadius: 12, background: "#000", display: "block" }}
              />
              <div className="app-sub" style={{ textAlign: "center", margin: "8px 0 0" }}>
                {scanNote}
              </div>
              <button type="button" className="secondary-btn" onClick={() => setScanning(false)}>
                キャンセル
              </button>
            </div>
          )}
          <div className="app-sub" style={{ marginBottom: 0, marginTop: scanning ? 0 : 4 }}>
            バーコードから商品名の自動入力を試みます（商品データベースにない場合は見つからず、手入力をお願いすることがあります）
          </div>
          <label>カテゴリ</label>
          <select value={fCategory} onChange={(e) => setFCategory(e.target.value)}>
            <option value="肉">肉</option>
            <option value="魚">魚</option>
            <option value="野菜">野菜</option>
            <option value="乳製品">乳製品</option>
            <option value="調味料">調味料</option>
            <option value="その他">その他</option>
          </select>
          <label>期限</label>
          <div className="radio-row">
            {(["賞味", "消費", "不明"] as const).map((v) => (
              <div
                key={v}
                className={`radio-chip${fExpiryType === v ? " selected" : ""}`}
                onClick={() => setFExpiryType(v)}
              >
                {v === "賞味" ? "賞味期限" : v === "消費" ? "消費期限" : "不明"}
              </div>
            ))}
          </div>
          {fExpiryType !== "不明" && (
            <div>
              <label>期限日</label>
              <input type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} />
            </div>
          )}
          <label>メモ</label>
          <textarea placeholder="任意" value={fMemo} onChange={(e) => setFMemo(e.target.value)} />
          <button className="primary-btn" onClick={saveItem} disabled={saving}>
            {saving ? "保存しています…" : "保存する"}
          </button>
        </div>
      </div>

      {/* AI相談モーダル */}
      <div className={`modal-overlay${aiOpen ? " active" : ""}`} onClick={(e) => e.target === e.currentTarget && setAiOpen(false)}>
        <div className="modal-sheet">
          <div className="modal-head">
            <div className="modal-title">AIと献立を相談する</div>
            <button className="close-x" onClick={() => setAiOpen(false)}>
              ✕
            </button>
          </div>
          {!aiShowResult ? (
            <div>
              <div className="app-sub" style={{ marginBottom: 0 }}>
                家族のアレルギーや、家にある調理器具などを「設定」から登録しておくと、AI回答の質が良くなります
              </div>
              <label>いつの献立?</label>
              <div className="meal-grid">
                {MEALS.map((m) => (
                  <div
                    key={m}
                    className={`meal-chip${aiMeal === m ? " selected" : ""}`}
                    onClick={() => setAiMeal(m)}
                  >
                    {m}
                  </div>
                ))}
              </div>
              <label>何人前?</label>
              <input type="number" min={1} value={aiServings} onChange={(e) => setAiServings(e.target.value)} />
              <label>誰と食べる?</label>
              {family.length === 0 ? (
                <div className="app-sub">設定画面の「家族設定」で登録すると、ここから選べます</div>
              ) : (
                <div className="allergy-mini-grid">
                  {family.map((m) => {
                    const label = familyLabels(family)[m.id];
                    return (
                      <div
                        key={m.id}
                        className={`allergy-mini${aiFamilySelected.includes(m.id) ? " selected" : ""}`}
                        onClick={() =>
                          setAiFamilySelected((prev) =>
                            prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                          )
                        }
                      >
                        {label}
                      </div>
                    );
                  })}
                </div>
              )}
              <label>今の気分・好き嫌い</label>
              <textarea
                placeholder="例）さっぱりしたものが食べたい、辛いものは苦手、和食・洋食の気分、豆腐は絶対に使いたい"
                value={aiMood}
                onChange={(e) => setAiMood(e.target.value)}
              />
              <label>アレルギー</label>
              <div className="allergy-mini-grid">
                {ALLERGY_LIST.map((a) => (
                  <div
                    key={a}
                    className={`allergy-mini${aiAllergy.includes(a) ? " selected" : ""}`}
                    onClick={() =>
                      setAiAllergy((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]))
                    }
                  >
                    {a}
                  </div>
                ))}
              </div>
              <label>その他備考</label>
              <textarea placeholder="任意" value={aiNote} onChange={(e) => setAiNote(e.target.value)} />
              <button className="primary-btn" onClick={generatePrompt}>
                決定
              </button>
            </div>
          ) : (
            <div className="prompt-result">
              <label>生成されたプロンプト（コピーしてお使いのAIに貼り付けてください）</label>
              <textarea readOnly value={aiPrompt} />
              <div className="copy-status">{copyStatus}</div>
              <button className="primary-btn" onClick={copyPrompt}>
                コピーする
              </button>
              <button className="secondary-btn" onClick={() => setAiShowResult(false)}>
                条件を編集する
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 買い物リストモーダル */}
      <div
        className={`modal-overlay${shoppingOpen ? " active" : ""}`}
        onClick={(e) => e.target === e.currentTarget && setShoppingOpen(false)}
      >
        <div className="modal-sheet">
          <div className="modal-head">
            <div className="modal-title">買い物リストを作る</div>
            <button className="close-x" onClick={() => setShoppingOpen(false)}>
              ✕
            </button>
          </div>
          {shoppingRows === null ? (
            <div>
              <label>AIの回答を貼り付け</label>
              <textarea
                style={{ minHeight: 220 }}
                placeholder={"AIから返ってきた献立の回答をそのまま貼り付けてください（「使用する材料」を含む部分があれば自動で拾います）"}
                value={shoppingInput}
                onChange={(e) => setShoppingInput(e.target.value)}
              />
              <button className="primary-btn" onClick={buildShoppingList}>
                リストを作る
              </button>
            </div>
          ) : (
            <div>
              <h2 className="section-title">🛒 買うもの（{shoppingRows.filter((r) => !r.inStock).length}）</h2>
              <div className="notice-list">
                {shoppingRows.filter((r) => !r.inStock).length === 0 ? (
                  <div className="empty-msg">買い足すものはありません</div>
                ) : (
                  shoppingRows
                    .filter((r) => !r.inStock)
                    .map((r, i) => (
                      <div className="notice-card warn" key={i}>
                        <div className="notice-name">{r.name}</div>
                        <div className="notice-days">{r.amount}</div>
                      </div>
                    ))
                )}
              </div>
              <h2 className="section-title">✅ 家にあるもの（{shoppingRows.filter((r) => r.inStock).length}）</h2>
              <div className="notice-list">
                {shoppingRows.filter((r) => r.inStock).length === 0 ? (
                  <div className="empty-msg">該当するものはありません</div>
                ) : (
                  shoppingRows
                    .filter((r) => r.inStock)
                    .map((r, i) => (
                      <div className="notice-card" key={i}>
                        <div className="notice-name">{r.name}</div>
                        <div className="notice-days">{r.amount}</div>
                      </div>
                    ))
                )}
              </div>
              <button className="secondary-btn" onClick={() => setShoppingRows(null)}>
                貼り直す
              </button>
            </div>
          )}
        </div>
      </div>

      <div className={`toast${toast ? " show" : ""}`}>{toast}</div>
    </div>
  );
}
