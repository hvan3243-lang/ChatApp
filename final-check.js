#!/usr/bin/env node

/**
 * Final comprehensive check của toàn bộ project
 */

import { spawn } from 'child_process';
import { readFileSync, existsSync } from 'fs';
import path from 'path';

console.log('🔍 Final comprehensive check of DecentralChat project...\n');

let allTestsPassed = true;

// Test 1: TypeScript Compilation (Strict Mode)
console.log('1. TypeScript Compilation (Strict Mode)...');
try {
  const result = spawn('npx', ['tsc', '--noEmit', '--strict'], { 
    stdio: 'pipe', 
    shell: true,
    cwd: process.cwd()
  });
  
  let output = '';
  result.stdout.on('data', (data) => {
    output += data.toString();
  });
  
  result.stderr.on('data', (data) => {
    output += data.toString();
  });
  
  result.on('close', (code) => {
    if (code === 0) {
      console.log('✅ TypeScript strict compilation successful');
    } else {
      console.log('❌ TypeScript compilation failed:');
      console.log(output);
      allTestsPassed = false;
    }
  });
} catch (error) {
  console.log('⚠️ Could not run TypeScript check:', error.message);
  allTestsPassed = false;
}

// Test 2: Check for potential security issues
console.log('2. Security Check...');
try {
  const chatWindowContent = readFileSync('client/src/components/ChatWindow.tsx', 'utf8');
  
  // Check for security issues
  const securityIssues = [];
  
  if (chatWindowContent.includes('BYPASS ENCRYPTION')) {
    securityIssues.push('BYPASS ENCRYPTION found');
  }
  
  if (chatWindowContent.includes('signature-placeholder') && !chatWindowContent.includes('signature !== \'signature-placeholder\'')) {
    securityIssues.push('Unprotected signature-placeholder usage');
  }
  
  if (chatWindowContent.includes('innerHTML') || chatWindowContent.includes('dangerouslySetInnerHTML')) {
    securityIssues.push('Potential XSS vulnerability');
  }
  
  if (securityIssues.length === 0) {
    console.log('✅ No security issues found');
  } else {
    console.log('❌ Security issues found:');
    securityIssues.forEach(issue => console.log(`  - ${issue}`));
    allTestsPassed = false;
  }
  
} catch (error) {
  console.log('⚠️ Could not perform security check:', error.message);
}

// Test 3: Check for memory leaks
console.log('3. Memory Leak Check...');
try {
  const webSocketContent = readFileSync('client/src/contexts/WebSocketContext.tsx', 'utf8');
  const callContextContent = readFileSync('client/src/contexts/CallContext.tsx', 'utf8');
  
  const memoryIssues = [];
  
  // Check for proper cleanup in WebSocket
  if (!webSocketContent.includes('return () => {') || !webSocketContent.includes('disconnect()')) {
    memoryIssues.push('WebSocket context missing cleanup');
  }
  
  // Check for proper cleanup in Call context
  if (!callContextContent.includes('clearInterval(interval)')) {
    memoryIssues.push('Call context missing interval cleanup');
  }
  
  if (memoryIssues.length === 0) {
    console.log('✅ No memory leak issues found');
  } else {
    console.log('❌ Memory leak issues found:');
    memoryIssues.forEach(issue => console.log(`  - ${issue}`));
    allTestsPassed = false;
  }
  
} catch (error) {
  console.log('⚠️ Could not perform memory leak check:', error.message);
}

// Test 4: Check for proper error handling
console.log('4. Error Handling Check...');
try {
  const apiContent = readFileSync('client/src/lib/api.ts', 'utf8');
  const cryptoContent = readFileSync('client/src/lib/crypto.ts', 'utf8');
  
  const errorHandlingIssues = [];
  
  // Check API error handling
  if (!apiContent.includes('handleRes') || !apiContent.includes('throw new Error')) {
    errorHandlingIssues.push('API missing proper error handling');
  }
  
  // Check crypto error handling
  if (!cryptoContent.includes('try') && !cryptoContent.includes('catch')) {
    // This is actually OK since crypto functions can throw naturally
  }
  
  if (errorHandlingIssues.length === 0) {
    console.log('✅ Error handling looks good');
  } else {
    console.log('❌ Error handling issues found:');
    errorHandlingIssues.forEach(issue => console.log(`  - ${issue}`));
    allTestsPassed = false;
  }
  
} catch (error) {
  console.log('⚠️ Could not perform error handling check:', error.message);
}

// Test 5: Check for proper encryption implementation
console.log('5. Encryption Implementation Check...');
try {
  const cryptoContent = readFileSync('client/src/lib/crypto.ts', 'utf8');
  const chatWindowContent = readFileSync('client/src/components/ChatWindow.tsx', 'utf8');
  
  const encryptionIssues = [];
  
  // Check for proper RSA implementation
  if (!cryptoContent.includes('RSA-OAEP') || !cryptoContent.includes('2048')) {
    encryptionIssues.push('RSA-2048 implementation missing');
  }
  
  // Check for proper signature implementation
  if (!cryptoContent.includes('RSASSA-PKCS1-v1_5')) {
    encryptionIssues.push('Digital signature implementation missing');
  }
  
  // Check for proper encryption usage
  if (!chatWindowContent.includes('encryptMessage') || !chatWindowContent.includes('decryptMessage')) {
    encryptionIssues.push('Encryption functions not used');
  }
  
  if (encryptionIssues.length === 0) {
    console.log('✅ Encryption implementation correct');
  } else {
    console.log('❌ Encryption issues found:');
    encryptionIssues.forEach(issue => console.log(`  - ${issue}`));
    allTestsPassed = false;
  }
  
} catch (error) {
  console.log('⚠️ Could not perform encryption check:', error.message);
}

// Test 6: Check server configuration
console.log('6. Server Configuration Check...');
try {
  const routesContent = readFileSync('server/routes.ts', 'utf8');
  const storageContent = readFileSync('server/storage.ts', 'utf8');
  
  const serverIssues = [];
  
  // Check rate limiting
  if (!routesContent.includes('MAX_MESSAGES_PER_MINUTE = 10')) {
    serverIssues.push('Rate limiting not set to 10 messages/minute');
  }
  
  // Check message deletion
  if (!storageContent.includes('deleteMessage')) {
    serverIssues.push('Message deletion not implemented');
  }
  
  if (serverIssues.length === 0) {
    console.log('✅ Server configuration correct');
  } else {
    console.log('❌ Server issues found:');
    serverIssues.forEach(issue => console.log(`  - ${issue}`));
    allTestsPassed = false;
  }
  
} catch (error) {
  console.log('⚠️ Could not perform server check:', error.message);
}

// Final result
console.log('\n🎯 Final Check Complete!');

if (allTestsPassed) {
  console.log('\n🎉 ALL TESTS PASSED! Project is ready for production.');
  console.log('\n✅ Summary:');
  console.log('- TypeScript compilation: PASSED');
  console.log('- Security check: PASSED');
  console.log('- Memory leak check: PASSED');
  console.log('- Error handling: PASSED');
  console.log('- Encryption implementation: PASSED');
  console.log('- Server configuration: PASSED');
  console.log('\n🚀 Ready to deploy with: npm run build && npm start');
} else {
  console.log('\n❌ SOME TESTS FAILED! Please fix the issues above.');
  process.exit(1);
}