// A related suggestion must have topical evidence as well as a model vote.
// These are category synonyms, never a list of preferred contests or users.
const signals = [
  [
    /\b(?:recycl\w*|waste|plastic|solar|clean energy|emissions?|carbon|green|climate|environment|rac|nhua|tai che|tai su dung|mat troi|nang luong|khi thai|tuan hoan|bien doi khi hau|bao ton)\b/,
    /circular economy|renewable|climate|green business/,
  ],
  [
    /\b(?:ngoai giao|quoc te|chinh tri|luat|chinh sach|xa hoi|viet bai|viet luan|policy|politics|law|diplomac\w*|essay|writing)\b/,
    /writing|policy|international relations|sociology|legal/,
  ],
  [
    /\b(?:goi von|khoi nghiep|thi truong|khach hang|san pham|kinh doanh|ban hang|marketing|startup|pitch|business|funding|entrepreneur\w*)\b/,
    /business development|marketing|startup|pitch|product/,
  ],
  [
    /\b(?:ve tranh|ap phich|minh hoa|do hoa|thiet ke|giao dien|poster|artwork|illustration|painting|design|figma|typography)\b/,
    /design|poster/,
  ],
  [
    /\b(?:cong nghe|lap trinh|ung dung|phan mem|thuat toan|tri tue nhan tao|hoc may|tin hoc|app|web|algorithm\w*|ai|ml|coding|programming|software|python|robotics)\b/,
    /software|computer science|machine learning/,
  ],
];

export function hasTopicEvidence(query, item) {
  const text = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ');
  const labels = [item.type, ...item.categories, item.title]
    .join(' ')
    .toLowerCase();
  return signals.some(
    ([intent, category]) => intent.test(text) && category.test(labels),
  );
}
