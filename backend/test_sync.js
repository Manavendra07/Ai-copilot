import axios from 'axios';

async function testSync() {
  const payload = {
    companyId: 'hospital',
    url: 'https://www.fortishealthcare.com/location/fortis-hospital-noida'
  };

  try {
    console.log("🚀 Testing /api/sync endpoint...");
    const response = await axios.post('http://localhost:5000/api/sync', payload);
    console.log("✅ Sync success:", response.data.message);
    console.log("📋 Preview:", JSON.stringify(response.data.preview, null, 2));
  } catch (error) {
    console.error("❌ Sync test failed:", error.response?.data || error.message);
  }
}

testSync();
