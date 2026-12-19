'use strict';

const sectionMapping = {
  '新園段': { file: '2802_Luzhu_Xinyuan_data.json', code: 2802 },
  '中華段': { file: '2833_Luzhu_Zhonghua_data.json', code: 2833 },
};

const $ = (id) => document.getElementById(id);
const districtSelect = $('district');
const sectionSelect = $('section');
const caseTypeSelect = $('case-type');
const partitionFields = $('partition-fields');
const appraisalFields = $('appraisal-fields');
const resultBox = $('result');
const resultText = $('result-text');
const resetBtn = $('reset-btn');

// 快取：同一份 JSON 只抓一次
const jsonCache = new Map();
async function fetchJson(url) {
  if (!jsonCache.has(url)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}：${url}`);
    jsonCache.set(url, await response.json());
  }
  return jsonCache.get(url);
}

function showResult(message) {
  resultText.textContent = message;
  resultBox.style.display = 'block';
  resetBtn.style.display = 'inline-block';
}

function fillOptions(select, values, placeholder) {
  select.replaceChildren(new Option(placeholder, ''));
  for (const value of values) select.add(new Option(value, value));
}

async function initDistricts() {
  try {
    const data = await fetchJson('district_data.json');
    fillOptions(districtSelect, Object.keys(data), '請選擇行政區');
    districtSelect.addEventListener('change', () => {
      const sections = data[districtSelect.value];
      if (sections) {
        fillOptions(sectionSelect, sections, '請選擇地段');
        sectionSelect.disabled = false;
      } else {
        fillOptions(sectionSelect, [], '請先選擇行政區');
        sectionSelect.disabled = true;
      }
    });
  } catch (error) {
    console.error('Error loading district data:', error);
    showResult('行政區資料讀取錯誤，請重新整理頁面');
  }
}

// 依案件類型顯示專用欄位：鑑界→鑑定點數；分割→分割線段／確認點數
caseTypeSelect.addEventListener('change', () => {
  appraisalFields.style.display = caseTypeSelect.value === '鑑界案件' ? 'block' : 'none';
  partitionFields.style.display = caseTypeSelect.value === '分割案件' ? 'block' : 'none';
});

function readIntAtLeast(id, label, min) {
  const raw = $(id).value.trim();
  const value = Number(raw);
  if (raw === '' || !Number.isInteger(value) || value < min) {
    throw new Error(`${label}必須是 ${min} 以上的整數`);
  }
  return value;
}

// 地號正規化：台灣地號 8 碼＝母號 4 碼＋子號 4 碼，各自靠右補零。
// 支援民眾慣用寫法：312-3、1-17、66-9、312（無子號）、03120003（已 8 碼）；
// 全形數字／全形連字號自動轉半形，空白忽略。格式錯誤直接丟錯，不靜默算錯。
function normalizeLandNumber(rawInput) {
  const cleaned = String(rawInput ?? '')
    .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10))
    .replace(/－/g, '-')
    .replace(/\s+/g, '');
  if (/^\d{8}$/.test(cleaned)) return cleaned;
  const match = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(cleaned);
  if (!match) {
    throw new Error('地號格式不正確，請輸入如 312-3 或 03120003');
  }
  const mother = match[1].padStart(4, '0');
  const sub = (match[2] ?? '0').padStart(4, '0');
  return mother + sub;
}

function getTier(area, tiers) {
  const tier = tiers.find((t) => area >= t.min && (t.max === null || area < t.max));
  if (!tier) throw new Error(`面積 ${area} 不在收費級距內`);
  return tier;
}

async function calculateFee(landData, caseType, inputs, landNumberInfo) {
  const area = Number(landData.登記面積 ?? landData.面積);
  if (!Number.isFinite(area) || area < 0) throw new Error('此地號的登記面積資料異常');

  const feeData = await fetchJson('fee_standards.json');
  const feeStandard = feeData.find((item) => item['案件類型'] === caseType);
  if (!feeStandard) throw new Error('費用資料錯誤：找不到案件類型');

  const tier = getTier(area, feeStandard.tiers);
  const baseFee = tier.baseFee;
  const lines = [
    `地號：${landNumberInfo.normalized}${landNumberInfo.raw !== landNumberInfo.normalized ? `（原輸入：${landNumberInfo.raw}）` : ''}`,
    `登記面積：${area} 平方公尺（${caseType === '分割案件' ? '分割前每筆地號' : '每筆地號'}）`,
    `基本費級距：${tier.級距 ?? ''}，基本費 ${baseFee} 元`,
  ];
  let extraFee = 0;
  if (caseType === '鑑界案件') {
    // 附表一：每 5 個指定鑑定界址點 1 單位，不足 5 點以 5 點計
    const { pointsPerUnit, unitFee } = feeStandard.survey;
    const units = Math.ceil(inputs.appraisalPoints / pointsPerUnit);
    extraFee = units * unitFee;
    lines.push(`施測費：鑑定 ${inputs.appraisalPoints} 點 ÷ ${pointsPerUnit} 點/單位 = ${units} 單位 × ${unitFee} 元 = ${extraFee} 元（含界標成本）`);
  } else if (caseType === '分割案件') {
    const lineFeeTotal = inputs.partitionLines * feeStandard.lineFee;
    const confirmationTotal = inputs.confirmationPoints * feeStandard.confirmationFee;
    extraFee = lineFeeTotal + confirmationTotal;
    lines.push(`施測費：${inputs.partitionLines} 線段 × ${feeStandard.lineFee} 元 = ${lineFeeTotal} 元（含界標成本；圖幅切分線段不重複計）`);
    if (inputs.confirmationPoints > 0) {
      lines.push(`確定界址點加繳：${inputs.confirmationPoints} 點 × ${feeStandard.confirmationFee} 元 = ${confirmationTotal} 元（未能埋設界標一併申請）`);
    }
  }
  lines.push(`總費用：${baseFee + extraFee} 元（基本費 ${baseFee} + 施測費等 ${extraFee}）`);
  showResult(lines.join('\n'));
}

$('land-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const district = districtSelect.value;
  const section = sectionSelect.value;
  const rawLandNumber = $('land-number').value.trim();
  const caseType = caseTypeSelect.value;

  if (!district || !section || !rawLandNumber || !caseType) {
    showResult('請完整填寫表單');
    return;
  }
  let landNumber;
  try {
    landNumber = normalizeLandNumber(rawLandNumber);
  } catch (error) {
    showResult(error.message);
    return;
  }
  $('land-number').value = landNumber;
  const mapping = sectionMapping[section];
  if (!mapping) {
    showResult('目前僅支援『新園段』與『中華段』的查詢');
    return;
  }

  try {
    const inputs = caseType === '鑑界案件'
      ? { appraisalPoints: readIntAtLeast('appraisal-points', '指定鑑定界址點數', 1) }
      : {
          partitionLines: readIntAtLeast('partition-lines', '分割線段數', 1),
          confirmationPoints: readIntAtLeast('confirmation-points', '確定界址點數', 0),
        };
    const data = await fetchJson(mapping.file);
    const landData = data.find(
      (item) => Number(item.地段) === mapping.code && Number(item.地號) === Number(landNumber),
    );
    if (!landData) {
      showResult(`未找到地號 ${landNumber} 的資料，請確認行政區、地段與地號`);
      return;
    }
    await calculateFee(landData, caseType, inputs, { raw: rawLandNumber, normalized: landNumber });
  } catch (error) {
    console.error(error);
    showResult(error.message || '資料讀取錯誤');
  }
});

resetBtn.addEventListener('click', () => {
  $('land-form').reset();
  resultBox.style.display = 'none';
  resultText.textContent = '';
  resetBtn.style.display = 'none';
  fillOptions(sectionSelect, [], '請先選擇行政區');
  sectionSelect.disabled = true;
  appraisalFields.style.display = 'none';
  partitionFields.style.display = 'none';
});

initDistricts();
