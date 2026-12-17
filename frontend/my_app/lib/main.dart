import 'package:flutter/foundation.dart' show kIsWeb, defaultTargetPlatform;
import 'package:flutter/material.dart';
import 'package:flutter/cupertino.dart';
import 'package:my_app/provider/authprovider.dart';
import 'package:provider/provider.dart';
import 'package:my_app/login_screen.dart';

void main() {
  runApp(const MyApp());
}

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    final bool useCupertino =
        !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => authprovider()..loadSavedSession()),
      ],
      child: useCupertino
          ? CupertinoApp(
              debugShowCheckedModeBanner: false,
              title: 'Flash USDT',
              theme: const CupertinoThemeData(
                primaryColor: CupertinoColors.systemPurple,
              ),
              home: LoginScreen(),
            )
          : MaterialApp(
              title: 'Flash USDT',
              debugShowCheckedModeBanner: false,
              theme: ThemeData(
                colorScheme: ColorScheme.fromSeed(seedColor: Colors.deepPurple),
                useMaterial3: true,
                fontFamily: 'Poppins',
              ),
              home: LoginScreen(),
            ),
    );
  }
}
