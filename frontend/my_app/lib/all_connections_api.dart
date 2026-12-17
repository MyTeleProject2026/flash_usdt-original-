static const String backupBaseUrl = String.fromEnvironment(
  'BACKUP_API_URL',
  defaultValue: baseUrl,
);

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
