// A made up member list shaped like Leah's sheet (example.com addresses only), for the deploy's import.
export const SAMPLE_MEMBER_LIST = [
  ["Name", "Status", "Level", "Email", "Capacity Assessment", "Energy", "Emotional", "Decision", "Leadership", "Relationship", "True north", "Word for 2027"],
  ["Dr. Ada Listwell", "In", "The Leadership Legacy ($10000)", "ada.listwell@example.com", "Taken Dec 5", "13", "14", "14", "16", "22", "Energy", "Enjoy"],
  ["Bea Listmore", "In", "The Becoming Year ($7000)", "bea.listmore@example.com", "Taken Dec 11", "20", "21", "21", "24", "21", "Relationship", "Focus"],
  ["Cora Listwait", "Waiting to hear", "", "cora.listwait@example.com", "Not yet"],
]
  .map((r) => r.join("\t"))
  .join("\n");

export const SAMPLE_MEMBER_LIST_SETTING = `base64:${Buffer.from(SAMPLE_MEMBER_LIST, "utf8").toString("base64")}`;
