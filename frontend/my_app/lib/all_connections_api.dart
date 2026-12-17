import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:my_app/provider/authprovider.dart';
import 'package:my_app/AllowencPage.dart';
import 'package:my_app/bottomnavigationbar.dart';
import 'package:my_app/create_account.dart';
import 'package:my_app/customnavigtion.dart';
import 'package:my_app/homepage.dart';
import 'package:my_app/login_screen.dart';
import 'package:my_app/mintAndBurn.dart';

class AllConnectionsApi {
  static const String baseUrl = 'https://flash-usdt-i41s.onrender.com';
  static const String backupBaseUrl = String.fromEnvironment(
    'BACKUP_API_URL',
    defaultValue: baseUrl,
  );

  // Auth routes (/api/auth)
  static const String registerEndpoint = '$baseUrl/api/auth/register';
  static const String loginEndpoint = '$baseUrl/api/auth/login';

  // Token routes (/api/token)
  static const String balanceEndpoint = '$baseUrl/api/token/balance';
  static const String allowanceEndpoint = '$baseUrl/api/token/allowance';
  static const String transferEndpoint = '$baseUrl/api/token/transfer';
  static const String mintEndpoint = '$baseUrl/api/token/mint';
  static const String burnEndpoint = '$baseUrl/api/token/burn';
  static const String approveEndpoint = '$baseUrl/api/token/approve';
  static const String transferFromEndpoint = '$baseUrl/api/token/transferFrom';

  static Future<String?> getSavedToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString('token');
  }

  static Future> _authHeaders({bool includeAuth = true}) async {
    final headers = <String, String>{
      'Content-Type': 'application/json',
    };
    if (includeAuth) {
      final token = await getSavedToken();
      if (token != null && token.isNotEmpty) {
        headers['Authorization'] = 'Bearer $token';
      }
    }
    return headers;
  }

  static Future<http.Response> postWithFallback({
    required String path,
    required Map<String, String> headers,
    required Map<String, dynamic> body,
  }) async {
    final primaryUri = Uri.parse('$baseUrl$path');
    try {
      final res = await http.post(
        primaryUri,
        headers: headers,
        body: jsonEncode(body),
      );
      if (res.statusCode < 500) return res;
    } catch (_) {
      // Fall through to backup endpoint
    }

    final fallbackUri = Uri.parse('$backupBaseUrl/api/connection$path');
    return http.post(
      fallbackUri,
      headers: headers,
      body: jsonEncode(body),
    );
  }

  // 1. Register -> POST /api/auth/register
  static Future<http.Response> registerUser({
    required String name,
    required String email,
    required String password,
  }) {
    return http.post(
      Uri.parse(registerEndpoint),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'name': name,
        'email': email,
        'password': password,
      }),
    );
  }

  // 2. Login -> POST /api/auth/login
  static Future<http.Response> loginUser({
    required String email,
    required String password,
  }) {
    return http.post(
      Uri.parse(loginEndpoint),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'email': email,
        'password': password,
      }),
    );
  }

  // 3. HomePage Balance -> GET /api/token/balance
  static Future<http.Response> fetchBalance({
    required String address,
  }) async {
    final uri = Uri.parse(balanceEndpoint).replace(
      queryParameters: {'address': address},
    );
    return http.get(
      uri,
      headers: await _authHeaders(),
    );
  }

  // 4. HomePage Send -> POST /api/token/transfer
  static Future<http.Response> sendTransfer({
    required String to,
    required String amount,
    required String address,
    required String privateKey,
  }) async {
    return http.post(
      Uri.parse(transferEndpoint),
      headers: await _authHeaders(),
      body: jsonEncode({
        'to': to,
        'amount': amount,
        'address': address,
        'privateKey': privateKey,
      }),
    );
  }

  // 5. Mint & Burn -> POST /api/token/mint and POST /api/token/burn
  static Future<http.Response> mintTokens({
    required String amount,
    required String address,
    required String privateKey,
  }) async {
    return http.post(
      Uri.parse(mintEndpoint),
      headers: await _authHeaders(),
      body: jsonEncode({
        'amount': amount,
        'address': address,
        'privateKey': privateKey,
      }),
    );
  }

  static Future<http.Response> burnTokens({
    required String amount,
    required String address,
    required String privateKey,
  }) async {
    return http.post(
      Uri.parse(burnEndpoint),
      headers: await _authHeaders(),
      body: jsonEncode({
        'amount': amount,
        'address': address,
        'privateKey': privateKey,
      }),
    );
  }

  // 6. Allowance / D Transfer -> GET /api/token/allowance, POST /api/token/approve, POST /api/token/transferFrom
  static Future<http.Response> fetchAllowance({
    required String owner,
    required String spender,
  }) async {
    final uri = Uri.parse(allowanceEndpoint).replace(
      queryParameters: {
        'owner': owner,
        'spender': spender,
      },
    );
    return http.get(
      uri,
      headers: await _authHeaders(),
    );
  }

  static Future<http.Response> approveAllowance({
    required String spender,
    required String amount,
    required String address,
    required String privateKey,
  }) async {
    return http.post(
      Uri.parse(approveEndpoint),
      headers: await _authHeaders(),
      body: jsonEncode({
        'spender': spender,
        'amount': amount,
        'address': address,
        'privateKey': privateKey,
      }),
    );
  }

  static Future<http.Response> transferFromAllowance({
    required String from,
    required String to,
    required String amount,
    required String address,
    required String privateKey,
  }) async {
    return http.post(
      Uri.parse(transferFromEndpoint),
      headers: await _authHeaders(),
      body: jsonEncode({
        'from': from,
        'to': to,
        'amount': amount,
        'address': address,
        'privateKey': privateKey,
      }),
    );
  }

  // Screen & provider references kept accessible in one place
  static Widget buildHomeScreen() => HomeScreen();
  static Widget buildHomePage() => HomePage();
  static Widget buildMintAndBurnScreen() => SwapScreen();
  static Widget buildAllowanceScreen() => AllowancePage();
  static Widget buildLoginScreen() => LoginScreen();
  static Widget buildCreateAccountScreen() => CreateAccountScreen();
  static Widget buildCustomNavScreen() => const CustomNavScreen();
  static authprovider createAuthProvider() => authprovider();
}
