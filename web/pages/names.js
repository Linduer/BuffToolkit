import {h,card,toast} from "../app.js";

export async function render(view) {
  const res = await fetch("/names.json");
  if (!res.ok) throw Error("未找到名称表，请检查 web 目录。");
  const rows = await res.json();
  const query = h("input",{class:"inp",type:"search",placeholder:"搜索编号、收藏品或武器名", "aria-label":"名称搜索"});
  const level = h("select",{class:"inp narrow","aria-label":"级别"},
    ["全部级别","消费级","工业级","军规级","受限","保密","隐秘"].map(t=>h("option",{text:t})));
  const count = h("span",{class:"hint","aria-live":"polite"});
  const body = h("tbody");
  const table = h("table",{class:"names-table"}, h("thead",{},h("tr",{},
    ["编号","收藏品 · G","级别 · C","武器标准名 · K–P","磨损区间 · I","类型"].map(text=>h("th",{text})))),body);
  const more = h("button",{class:"btn",text:"显示更多"});
  let matches = [], shown = 0;
  function copyCell(text) {
    const btn=h("button",{class:"copy-name",text,title:"点击复制 "+text});
    btn.onclick=async()=>{
      try {await navigator.clipboard.writeText(text); toast("已复制 "+text);}
      catch {window.prompt("请复制完整名称",text);}
    };
    return btn;
  }
  function append() {
    const slice = matches.slice(shown,shown+80);
    for(const row of slice) body.append(h("tr",{},row.map((v,i)=>h("td",{},i===1||i===3?copyCell(v):v))));
    shown += slice.length;
    more.hidden = shown>=matches.length;
    count.textContent=matches.length ? "已显示 "+shown+" / "+matches.length+" 条" : "没有匹配结果，请调整关键词或级别。";
  }
  function filter() {
    const terms=query.value.trim().toLowerCase().split(/\s+/);
    matches=rows.filter(r=>(!level.selectedIndex||r[2]===level.value)&&terms.every(t=>
      terms.length===1 && /^\d{1,3}$/.test(t) ? String(r[0])===t : r.join(" ").toLowerCase().includes(t)));
    shown=0;body.replaceChildren();append();
  }
  query.oninput=level.onchange=filter;
  more.onclick=append;
  view.append(card("收藏品与武器标准名","点击收藏品或武器名即可复制。台账每格填一个完整名称，普通和纪念品共用名称。隐秘级仅供核对。",
    h("div",{class:"row"},query,level,h("a",{class:"btn",href:"/names.xlsx",download:"收藏品-武器标准名字表.xlsx",text:"下载 Excel"})),
    count,h("div",{style:"overflow:auto;max-height:62vh"},table),more));
  filter();
}
