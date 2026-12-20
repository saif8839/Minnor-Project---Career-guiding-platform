const Node = require('../models/Node');

// Provider output is data: IDs, parent links and timestamps are server-owned.
function insertGeneratedNodes(nodes, parentId) {
  const categories = Node.schema.path('category').enumValues;
  const documents = nodes.map(({ label, description, icon, tags, category }) => ({
    label, description, icon, tags, parentId,
    category: categories.includes(category?.toLowerCase()) ? category.toLowerCase() : 'skill',
  }));
  return Node.insertMany(documents);
}

module.exports = { insertGeneratedNodes };
