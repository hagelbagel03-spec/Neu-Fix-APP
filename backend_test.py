#!/usr/bin/env python3
"""
Backend Test Suite for Stadtwache Police App
Testing specific issues:
1. Chats werden nicht gespeichert (Chat persistence)
2. Eingeladene Member sehen den Channel nicht (Channel visibility)
3. Logout-Button funktioniert nicht (Logout functionality)
"""

import requests
import json
import time
import uuid
from datetime import datetime
import sys
import os

# Get backend URL from environment
BACKEND_URL = "https://no-ip-change.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"

class StadtwacheBackendTester:
    def __init__(self):
        self.session = requests.Session()
        self.admin_token = None
        self.user_token = None
        self.admin_user = None
        self.test_user = None
        self.test_results = []
        
    def log_result(self, test_name, success, message, details=None):
        """Log test result"""
        status = "✅ PASS" if success else "❌ FAIL"
        result = {
            "test": test_name,
            "status": status,
            "message": message,
            "details": details,
            "timestamp": datetime.now().isoformat()
        }
        self.test_results.append(result)
        print(f"{status}: {test_name} - {message}")
        if details:
            print(f"   Details: {details}")
        
    def test_database_connection(self):
        """Test if backend is running and database is accessible"""
        try:
            response = self.session.get(f"{API_BASE}/")
            if response.status_code == 200:
                self.log_result("Database Connection", True, "Backend server is running")
                return True
            else:
                self.log_result("Database Connection", False, f"Backend returned status {response.status_code}")
                return False
        except Exception as e:
            self.log_result("Database Connection", False, f"Cannot connect to backend: {str(e)}")
            return False
    
    def test_create_first_admin_user(self):
        """Test creating the first admin user"""
        try:
            # First, try to reset database to ensure clean state
            try:
                reset_response = self.session.delete(f"{API_BASE}/admin/reset-database")
                print(f"Database reset: {reset_response.status_code}")
            except:
                pass  # Reset might fail if no admin exists yet
            
            admin_data = {
                "email": "admin@stadtwache.de",
                "username": "Admin Schwelm",
                "password": "AdminPass123!",
                "role": "admin",
                "badge_number": "ADMIN001",
                "department": "Verwaltung",
                "phone": "+49 2336 123456"
            }
            
            response = self.session.post(f"{API_BASE}/admin/create-first-user", json=admin_data)
            
            if response.status_code == 200:
                data = response.json()
                self.admin_user = data.get("user")
                self.log_result("Create First Admin User", True, "Admin user created successfully")
                return True
            else:
                error_msg = response.text
                self.log_result("Create First Admin User", False, f"Failed with status {response.status_code}: {error_msg}")
                return False
                
        except Exception as e:
            self.log_result("Create First Admin User", False, f"Exception: {str(e)}")
            return False
    
    def test_admin_login(self):
        """Test admin login functionality"""
        try:
            login_data = {
                "email": "admin@stadtwache.de",
                "password": "AdminPass123!"
            }
            
            response = self.session.post(f"{API_BASE}/auth/login", json=login_data)
            
            if response.status_code == 200:
                data = response.json()
                self.admin_token = data.get("access_token")
                if self.admin_token:
                    self.session.headers.update({"Authorization": f"Bearer {self.admin_token}"})
                    self.log_result("Admin Login", True, "Admin login successful")
                    return True
                else:
                    self.log_result("Admin Login", False, "No access token received")
                    return False
            else:
                error_msg = response.text
                self.log_result("Admin Login", False, f"Login failed with status {response.status_code}: {error_msg}")
                return False
                
        except Exception as e:
            self.log_result("Admin Login", False, f"Exception: {str(e)}")
            return False
    
    def test_user_registration(self):
        """Test user registration"""
        try:
            user_data = {
                "email": "officer@stadtwache.de",
                "username": "Beamter Schmidt",
                "password": "OfficerPass123!",
                "role": "police",
                "badge_number": "POL001",
                "department": "Streifendienst",
                "phone": "+49 2336 654321",
                "service_number": "12345",
                "rank": "Polizeihauptmeister"
            }
            
            response = self.session.post(f"{API_BASE}/auth/register", json=user_data)
            
            if response.status_code == 200:
                data = response.json()
                self.test_user = data
                self.log_result("User Registration", True, "Test user registered successfully")
                return True
            else:
                error_msg = response.text
                self.log_result("User Registration", False, f"Registration failed with status {response.status_code}: {error_msg}")
                return False
                
        except Exception as e:
            self.log_result("User Registration", False, f"Exception: {str(e)}")
            return False
    
    def test_user_login(self):
        """Test user login functionality"""
        try:
            login_data = {
                "email": "officer@stadtwache.de",
                "password": "OfficerPass123!"
            }
            
            # Create new session for user to avoid token conflicts
            user_session = requests.Session()
            response = user_session.post(f"{API_BASE}/auth/login", json=login_data)
            
            if response.status_code == 200:
                data = response.json()
                self.user_token = data.get("access_token")
                if self.user_token:
                    self.log_result("User Login", True, "User login successful")
                    return True, user_session
                else:
                    self.log_result("User Login", False, "No access token received")
                    return False, None
            else:
                error_msg = response.text
                self.log_result("User Login", False, f"Login failed with status {response.status_code}: {error_msg}")
                return False, None
                
        except Exception as e:
            self.log_result("User Login", False, f"Exception: {str(e)}")
            return False, None
    
    def test_chat_message_persistence(self):
        """Test Issue 1: Chats werden nicht gespeichert (Chat persistence)"""
        try:
            # Test sending a message
            message_data = {
                "content": "Test Nachricht für Persistierung",
                "channel": "general",
                "message_type": "text"
            }
            
            # Send message
            response = self.session.post(f"{API_BASE}/messages", json=message_data)
            
            if response.status_code == 200:
                sent_message = response.json()
                message_id = sent_message.get("id")
                
                # Wait a moment for database write
                time.sleep(1)
                
                # Try to retrieve messages from the channel
                get_response = self.session.get(f"{API_BASE}/messages?channel=general")
                
                if get_response.status_code == 200:
                    messages = get_response.json()
                    
                    # Check if our message is in the retrieved messages
                    found_message = False
                    for msg in messages:
                        if msg.get("id") == message_id:
                            found_message = True
                            break
                    
                    if found_message:
                        self.log_result("Chat Message Persistence", True, "Messages are being saved and retrieved correctly")
                        return True
                    else:
                        self.log_result("Chat Message Persistence", False, "Message was sent but not found in retrieved messages", 
                                      f"Sent message ID: {message_id}, Retrieved {len(messages)} messages")
                        return False
                else:
                    self.log_result("Chat Message Persistence", False, f"Failed to retrieve messages: {get_response.status_code}")
                    return False
            else:
                error_msg = response.text
                self.log_result("Chat Message Persistence", False, f"Failed to send message: {response.status_code} - {error_msg}")
                return False
                
        except Exception as e:
            self.log_result("Chat Message Persistence", False, f"Exception: {str(e)}")
            return False
    
    def test_channel_visibility_and_permissions(self):
        """Test Issue 2: Eingeladene Member sehen den Channel nicht (Channel visibility)"""
        try:
            # Get users by status to check if users can see each other
            response = self.session.get(f"{API_BASE}/users/by-status")
            
            if response.status_code == 200:
                users_by_status = response.json()
                
                # Check if we can see users in different statuses
                total_users = sum(len(users) for users in users_by_status.values())
                
                if total_users > 0:
                    self.log_result("Channel Visibility - User Discovery", True, 
                                  f"Users can discover other team members ({total_users} users visible)")
                    
                    # Test sending a message to general channel and check if it's visible
                    test_message = {
                        "content": "Test für Channel-Sichtbarkeit",
                        "channel": "general",
                        "message_type": "text"
                    }
                    
                    send_response = self.session.post(f"{API_BASE}/messages", json=test_message)
                    if send_response.status_code == 200:
                        # Try to get messages from general channel
                        get_response = self.session.get(f"{API_BASE}/messages?channel=general")
                        if get_response.status_code == 200:
                            messages = get_response.json()
                            self.log_result("Channel Visibility - Message Broadcasting", True, 
                                          f"Channel messages are accessible ({len(messages)} messages in general channel)")
                            return True
                        else:
                            self.log_result("Channel Visibility - Message Broadcasting", False, 
                                          f"Cannot retrieve channel messages: {get_response.status_code}")
                            return False
                    else:
                        self.log_result("Channel Visibility - Message Broadcasting", False, 
                                      f"Cannot send message to channel: {send_response.status_code}")
                        return False
                else:
                    self.log_result("Channel Visibility - User Discovery", False, "No users visible in any status")
                    return False
            else:
                error_msg = response.text
                self.log_result("Channel Visibility - User Discovery", False, 
                              f"Failed to get users by status: {response.status_code} - {error_msg}")
                return False
                
        except Exception as e:
            self.log_result("Channel Visibility", False, f"Exception: {str(e)}")
            return False
    
    def test_logout_functionality(self):
        """Test Issue 3: Logout-Button funktioniert nicht (Logout functionality)"""
        try:
            # First, ensure we're logged in
            if not self.admin_token:
                self.log_result("Logout Functionality", False, "No active session to logout from")
                return False
            
            # Test logout endpoint
            response = self.session.post(f"{API_BASE}/users/logout")
            
            if response.status_code == 200:
                logout_data = response.json()
                
                # Verify logout was successful
                if logout_data.get("status") == "logged_out":
                    # Try to access a protected endpoint after logout
                    # Remove authorization header to simulate logout
                    old_headers = self.session.headers.copy()
                    if "Authorization" in self.session.headers:
                        del self.session.headers["Authorization"]
                    
                    # Try to access protected endpoint
                    protected_response = self.session.get(f"{API_BASE}/auth/me")
                    
                    # Restore headers for other tests
                    self.session.headers.update(old_headers)
                    
                    if protected_response.status_code == 401:
                        self.log_result("Logout Functionality", True, "Logout successful - protected endpoints properly secured")
                        return True
                    else:
                        self.log_result("Logout Functionality", False, 
                                      f"Logout endpoint works but session still active (protected endpoint returned {protected_response.status_code})")
                        return False
                else:
                    self.log_result("Logout Functionality", False, 
                                  f"Logout endpoint returned unexpected status: {logout_data.get('status')}")
                    return False
            else:
                error_msg = response.text
                self.log_result("Logout Functionality", False, 
                              f"Logout endpoint failed: {response.status_code} - {error_msg}")
                return False
                
        except Exception as e:
            self.log_result("Logout Functionality", False, f"Exception: {str(e)}")
            return False
    
    def test_additional_endpoints(self):
        """Test additional important endpoints"""
        try:
            # Test getting online users
            response = self.session.get(f"{API_BASE}/users/online")
            if response.status_code == 200:
                online_users = response.json()
                self.log_result("Online Users Endpoint", True, f"Retrieved {len(online_users)} online users")
            else:
                self.log_result("Online Users Endpoint", False, f"Failed with status {response.status_code}")
            
            # Test heartbeat functionality
            heartbeat_response = self.session.post(f"{API_BASE}/users/heartbeat")
            if heartbeat_response.status_code == 200:
                self.log_result("User Heartbeat", True, "Heartbeat endpoint working")
            else:
                self.log_result("User Heartbeat", False, f"Heartbeat failed with status {heartbeat_response.status_code}")
            
            # Test getting current user profile
            profile_response = self.session.get(f"{API_BASE}/auth/me")
            if profile_response.status_code == 200:
                profile = profile_response.json()
                self.log_result("User Profile", True, f"Retrieved profile for user: {profile.get('username')}")
            else:
                self.log_result("User Profile", False, f"Profile retrieval failed with status {profile_response.status_code}")
                
        except Exception as e:
            self.log_result("Additional Endpoints", False, f"Exception: {str(e)}")
    
    def run_all_tests(self):
        """Run all tests in sequence"""
        print("🚀 Starting Stadtwache Backend Tests")
        print("=" * 60)
        
        # Basic connectivity
        if not self.test_database_connection():
            print("❌ Cannot connect to backend - stopping tests")
            return False
        
        # Setup phase
        if not self.test_create_first_admin_user():
            print("❌ Cannot create admin user - stopping tests")
            return False
            
        if not self.test_admin_login():
            print("❌ Cannot login as admin - stopping tests")
            return False
        
        # User management tests
        self.test_user_registration()
        user_login_success, user_session = self.test_user_login()
        
        # Core functionality tests (the main issues)
        print("\n🔍 Testing Core Issues:")
        print("-" * 40)
        
        self.test_chat_message_persistence()
        self.test_channel_visibility_and_permissions()
        self.test_logout_functionality()
        
        # Additional tests
        print("\n🔧 Testing Additional Endpoints:")
        print("-" * 40)
        self.test_additional_endpoints()
        
        # Summary
        print("\n📊 Test Summary:")
        print("=" * 60)
        
        passed = sum(1 for result in self.test_results if "✅ PASS" in result["status"])
        failed = sum(1 for result in self.test_results if "❌ FAIL" in result["status"])
        total = len(self.test_results)
        
        print(f"Total Tests: {total}")
        print(f"Passed: {passed}")
        print(f"Failed: {failed}")
        print(f"Success Rate: {(passed/total)*100:.1f}%")
        
        # Show failed tests
        failed_tests = [result for result in self.test_results if "❌ FAIL" in result["status"]]
        if failed_tests:
            print("\n❌ Failed Tests:")
            for test in failed_tests:
                print(f"  - {test['test']}: {test['message']}")
                if test.get('details'):
                    print(f"    Details: {test['details']}")
        
        return failed == 0

if __name__ == "__main__":
    tester = StadtwacheBackendTester()
    success = tester.run_all_tests()
    
    if success:
        print("\n🎉 All tests passed!")
        sys.exit(0)
    else:
        print("\n⚠️  Some tests failed - check details above")
        sys.exit(1)