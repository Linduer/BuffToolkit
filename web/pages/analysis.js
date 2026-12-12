import {h,card,jobRunner,toast} from "../app.js";
export function render(view) {
  function task(title,desc,slug,inputs,args,label) {
    const log=h("div"),run=h("button",{class:"btn primary",text:label});
    run.onclick=()=>{const a=args();if(a)jobRunner(log,slug,a,title);};
    view.append(card(title,desc,h("div",{class:"row"},...inputs,run),log));
  }
  const market=h("input",{type:"checkbox"});
  task("期望检查","按台账逐组检查配方。默认使用台账成本，报告保存在输出目录的期望检查文件夹。","check",
    [h("label",{},market," 使用实时材料成本（耗时较长）")],()=>market.checked?["--market-cost"]:[],"检查全部配方");
  task("库存现价对比","使用已有库存和取得成本，按实际磨损区间查询 BUFF 挂单。请先同步买卖记录和库存，结果保存在输出目录的库存文件夹。","compare",[],()=>[],"开始比价");
  const wear=h("input",{class:"inp narrow",type:"number",min:0,max:1,step:"any",placeholder:"归一化磨损","aria-label":"目标归一化磨损"});
  const values=h("input",{class:"inp",placeholder:"依次输入产物期望，如 59.8, 4.39","aria-label":"各收藏品期望"});
  task("混打寻优","将 2 至 5 份同级 curve.json 依次命名为曲线1.json、曲线2.json 等，放入程序旁的优化输入文件夹。填写目标归一化磨损和各收藏品的产物期望。","mix",[wear,values],()=>{
    const list=values.value.trim().split(/[,，\s]+/);
    if(!wear.value||!wear.checkValidity()||list.length<2||list.length>5||list.some(v=>!Number.isFinite(+v)||+v<=0)){
      toast("请填 0 到 1 的目标磨损和 2 至 5 个正数期望","err");return;
    }
    return [wear.value,...list];
  },"计算配比");
  task("炼金优化 DP","读取优化输入文件夹中的 DP.json，按材料与产物价格曲线优化十件配比。请先参考示例填写自己的数据。结果写入输出目录的炼金优化_DP 文件夹。","dp",[],()=>[],"运行优化");
}
