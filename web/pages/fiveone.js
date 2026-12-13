/* 五合一：同箱组 5 件隐秘材料 → 刀具/手套池实时测算 */
import { h, card, refreshStatus, api, toast, jobRunner, statBox } from "../app.js";

const WEAR_PRESETS = [
  ["0.0699", "崭新出厂"],
  ["0.1499", "略有磨损"],
  ["0.3799", "久经沙场"],
  ["0.4499", "破损不堪"],
  ["0.95", "战痕累累"],
];

function fmt(v, digits = 2) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v !== "number") return String(v);
  return v.toLocaleString("zh-CN", { maximumFractionDigits: digits });
}

function pct(v) {
  return typeof v === "number" ? `${(v * 100).toFixed(2)}%` : "—";
}

export async function render(view) {
  const st = await refreshStatus();
  const sub = st.subscribe || {};
  let meta;
  try {
    meta = await api("/api/fiveone/meta");
  } catch (e) {
    view.append(card("五合一数据加载失败", e.message));
    return;
  }

  view.append(card("金色合同", "5 件普通隐秘材料来自同一箱组，产物池内每个刀具/手套条目等概率。页面加载和查看箱组不扣次，点击计算后扣 1 次。",
    h("div", { class: "grid3" },
      statBox("订阅", sub.local ? "本地自用" : sub.active ? sub.exp_str : "未激活",
        (sub.local || sub.active) ? "ok" : "bad"),
      statBox("可用箱组", `${meta.group_count} 个`, "ok"),
      statBox("本月炼金次数", sub.local ? "不限" : sub.left >= 0 ? `剩余 ${sub.left}/${sub.quota}` : "—"))));

  const accountSel = h("select", { class: "inp" },
    h("option", { value: "", text: "自动选择第一个可用 BUFF 账户" }),
    (st.accounts || []).filter(a => a.buff_ok).map(a =>
      h("option", { value: a.name, text: a.name })));

  const groupSel = h("select", { class: "inp" },
    meta.groups.map(g => h("option", {
      value: g.key,
      text: `${g.name} · ${g.product_count} 个金色产物`,
    })));
  const groupInfo = h("div", { class: "hint" });
  const ratioIn = h("input", {
    class: "inp narrow",
    style: "max-width:180px",
    value: (() => {
      const n = parseFloat(localStorage.getItem("bt_fiveone_ratio"));
      return Number.isFinite(n) ? n : (meta.default_ratio ?? 1.2);
    })(),
  });
  const wearIn = h("input", {
    class: "inp narrow",
    style: "max-width:180px",
    list: "fiveone-wear-list",
    value: String(meta.default_product_wear ?? 0.0699),
  });
  const wearList = h("datalist", { id: "fiveone-wear-list" },
    WEAR_PRESETS.map(([v, label]) => h("option", { value: v, text: `${v} · ${label}` })));

  function updateGroupInfo() {
    const g = meta.groups.find(x => x.key === groupSel.value);
    if (!g) return;
    groupInfo.textContent = `材料：${g.materials.join(" / ")}。产物：${Object.entries(g.pool || {})
      .map(([k, v]) => `${k} ${v}`).join("，")}。`;
  }
  groupSel.onchange = updateGroupInfo;
  updateGroupInfo();

  const runBtn = h("button", { class: "btn primary", text: "开始五合一测算" });
  const logBox = h("div");
  runBtn.onclick = () => {
    const ratio = parseFloat(ratioIn.value);
    const wear = parseFloat(wearIn.value);
    if (!Number.isFinite(ratio) || ratio < 0) return toast("回报倍率门槛要填非负数字", "err");
    if (!Number.isFinite(wear) || wear <= 0 || wear > 1) return toast("产物归一磨损要填 0~1", "err");
    localStorage.setItem("bt_fiveone_ratio", String(ratio));
    const group = meta.groups.find(x => x.key === groupSel.value);
    if (!group) return toast("请先选择箱组", "err");
    if (!confirm(`开始测算「${group.name}」？产物池有 ${group.product_count} 个条目，实时取价可能持续较久，并扣 1 次炼金次数。`)) return;
    const params = JSON.stringify({
      group: group.key,
      min_ratio: ratio,
      product_wear: wear,
      account: accountSel.value || null,
    });
    jobRunner(logBox, "fiveone", ["--params", params], "五合一金色合同", (job, text) => {
      const match = /RESULT_JSON=(.+)/.exec(text || "");
      if (match) loadResult(match[1].trim());
      else if (job && job.status === "done") toast("计算完成，但未找到结果 JSON", "err");
    });
  };

  view.append(card("计算参数", "五件材料按同一目标归一磨损取最低单价簇。计算使用普通材料；未来可另行增加 StatTrak 开关。",
    h("label", { class: "f", text: "BUFF 账户" }), accountSel,
    h("label", { class: "f", text: "箱组 / 收藏品" }), groupSel, groupInfo,
    h("div", { class: "grid2" },
      h("div", {},
        h("label", { class: "f", text: "回报倍率门槛（1.2 = 期望比成本高 20%）" }), ratioIn),
      h("div", {},
        h("label", { class: "f", text: "产物目标归一磨损（决定金色产物磨损档）" }), wearIn, wearList)),
    h("div", { class: "hint warn", text: "说明：产物池价格覆盖不足时，缺价条目在保守期望中按 0 计；页面会单独显示真实覆盖率。" }),
    h("div", { class: "row", style: "margin-top:14px" }, h("div", {}, runBtn)),
    h("div", { style: "margin-top:14px" }, logBox)));

  const resultCard = card("测算结果");
  resultCard.style.display = "none";
  view.append(resultCard);

  async function loadResult(file) {
    let data;
    try {
      data = await api("/api/fiveone/result?file=" + encodeURIComponent(file));
    } catch (e) {
      return toast("读取五合一结果失败：" + e.message, "err");
    }
    resultCard.style.display = "";
    resultCard.replaceChildren();
    const m = data.metrics || {};
    const pass = !!m.meets_threshold;
    resultCard.append(
      h("h2", { text: `${data.group.name} · 五合一结果` }),
      h("div", { class: "desc", text: `目标产物归一磨损 ${fmt(data.params.product_wear, 6)}。${pass ? "达到门槛。" : "未达到门槛。"}` }),
      h("div", { class: "grid3" },
        statBox("五件成本", `¥${fmt(data.total_cost)}`),
        statBox("保守期望", `¥${fmt(m.expected_value_conservative)}`, pass ? "ok" : "warn"),
        statBox("回报倍率", fmt(m.return_ratio, 4), pass ? "ok" : "bad")),
      h("div", { class: "grid3", style: "margin-top:14px" },
        statBox("保守利润", `¥${fmt(m.profit_conservative)}`, m.profit_conservative >= 0 ? "ok" : "bad"),
        statBox("产物价格覆盖", pct(m.price_coverage), m.price_coverage === 1 ? "ok" : "warn"),
        statBox("门槛", `> ${fmt(m.threshold, 4)}`)),
      m.price_coverage < 1 ? h("div", { class: "hint warn",
        text: `产物池 ${m.pool_size} 个条目中有 ${m.pool_size - m.priced_product_count} 个当前缺价。保守期望按缺价=0，建议补刷后再判断。` }) : null,
      h("h2", { text: "推荐五件材料", style: "margin-top:18px" }),
      h("div", { class: "row", style: "margin-bottom:8px" },
        h("a", { class: "btn primary", href: "/api/download?dir=output&sub=" + encodeURIComponent(data.xlsx),
          download: data.xlsx.split("/").pop(), text: "下载 Excel" })),
      materialTable(data.materials || []),
      h("h2", { text: `金色产物池（${(data.products || []).length} 项）`, style: "margin-top:18px" }),
      productTable(data.products || []),
      h("details", { class: "ref", style: "margin-top:14px" },
        h("summary", { text: "计算口径" }),
        h("div", { class: "hint" }, (data.assumptions || []).map(x => h("div", { text: "· " + x })))));
    toast(`五合一测算完成：${pass ? "达到门槛" : "未达门槛"}`, pass ? "ok" : "info");
  }
}

function materialTable(rows) {
  return h("div", { style: "overflow:auto;max-height:340px" },
    h("table", { class: "tbl" },
      h("thead", {}, h("tr", {},
        ["材料", "档位", "实际磨损", "数量", "单价", "小计"].map(x => h("th", { text: x })))),
      h("tbody", {}, rows.map(x => h("tr", {},
        h("td", { text: x.name_cn }),
        h("td", { text: x.tier }),
        h("td", { text: fmt(x.actual_wear, 6) }),
        h("td", { text: `${x.count} / 5` }),
        h("td", { text: `¥${fmt(x.unit_price)}` }),
        h("td", { text: `¥${fmt(x.subtotal)}` }))))));
}

function productTable(rows) {
  const sorted = [...rows].sort((a, b) => {
    if (a.missing_price !== b.missing_price) return a.missing_price ? 1 : -1;
    return (b.price || 0) - (a.price || 0);
  });
  return h("div", { style: "overflow:auto;max-height:520px" },
    h("table", { class: "tbl" },
      h("thead", {}, h("tr", {},
        ["产物", "类别", "档位", "概率", "价格", "期望贡献", "状态"].map(x => h("th", { text: x })))),
      h("tbody", {}, sorted.map(x => h("tr", {},
        h("td", { text: x.market_name }),
        h("td", { text: x.category }),
        h("td", { text: x.tier }),
        h("td", { text: pct(x.probability) }),
        h("td", { text: x.price === null ? "缺价" : `¥${fmt(x.price)}` }),
        h("td", { text: `¥${fmt(x.expected_contribution, 4)}` }),
        h("td", {}, h("span", { class: x.missing_price ? "tag warn" : "tag ok",
          text: x.missing_price ? "缺价按 0" : "已取价" })))))));
}
